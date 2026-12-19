import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteExpense, updateExpense } from "@/lib/actions/expenses";
import { disputePayment, markSent, voidPayment } from "@/lib/actions/payments";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, addExpense, crewByAction, idsOf, type Crew } from "./helpers/expenses";
import { cleanupTrip } from "./helpers/trips";

// Chặng 4 (v1.1) — stress chuỗi tiền: ghi khoản → "Mình đã chuyển" → sửa khoản sinh dòng hoàn lại → "Chưa nhận được"
// → sửa lại → hoàn tác, mỗi bước bắn song song nhiều lệnh giống nhau (2 tab / bấm đúp). Sau mỗi bước kiểm bất biến:
// mỗi lệnh đua chỉ đúng 1 thành công; số dư tổng 0; mỗi người Σnhận − Σchuyển còn lại = số dư + đã chuyển ròng;
// không dòng âm; money_version tăng đúng số lệnh thành công.

let sql: Sql;
const created: string[] = [];
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});

const PARALLEL = 6;

async function moneyVersion(c: Crew): Promise<number> {
  const [r] = await sql<
    { v: number }[]
  >`select money_version::int as v from trips where id = ${c.trip.tripId}`;
  return r.v;
}

async function checkInvariants(c: Crew): Promise<void> {
  const view = (await getTripView(c.trip.slug))!;
  expect(view.balances.reduce((a, b) => a + b.balanceVnd, 0)).toBe(0);
  const pays = await sql<{ from_member_id: string; to_member_id: string; amount_vnd: string }[]>`
    select from_member_id, to_member_id, amount_vnd from payments
     where trip_id = ${c.trip.tripId} and voided_at is null`;
  for (const m of view.members) {
    const receive = view.transfers
      .filter((l) => l.toId === m.id)
      .reduce((a, l) => a + l.remainingVnd, 0);
    const give = view.transfers
      .filter((l) => l.fromId === m.id)
      .reduce((a, l) => a + l.remainingVnd, 0);
    let net = 0;
    for (const p of pays) {
      if (p.from_member_id === m.id) net += Number(p.amount_vnd);
      if (p.to_member_id === m.id) net -= Number(p.amount_vnd);
    }
    const balance = view.balances.find((b) => b.memberId === m.id)?.balanceVnd ?? 0;
    expect(receive - give).toBe(balance + net);
  }
  for (const l of view.transfers) {
    expect(l.remainingVnd).toBeGreaterThanOrEqual(0);
    expect(l.paidVnd).toBeLessThanOrEqual(l.planVnd);
  }
}

// Bắn n lệnh giống nhau cùng lúc; trả số lệnh ok và id (nếu có) của lệnh thắng.
async function race<T extends { ok: boolean }>(n: number, run: () => Promise<T>) {
  const results = await Promise.all(Array.from({ length: n }, run));
  return { okCount: results.filter((r) => r.ok).length, winner: results.find((r) => r.ok) };
}

const line = async (c: Crew, from: string, to: string, kind: "pay" | "refund") =>
  (await getTripView(c.trip.slug))!.transfers.find(
    (l) => l.fromId === c.id[from] && l.toId === c.id[to] && l.kind === kind,
  );

describe("stress chuỗi tiền song song (Chặng 4)", () => {
  it("ghi → chuyển → sửa (hoàn lại) → chưa nhận được → sửa → hoàn tác → xóa: mỗi đợt chỉ 1 lệnh có tác dụng, bất biến giữ", async () => {
    const c = await crewByAction(sql, ["Hùng", "Linh", "Tuấn"]);
    created.push(c.trip.tripId);
    const all = ["Hùng", "Linh", "Tuấn"];
    const bia = await addExpense(c, {
      by: "Tuấn",
      title: "Bia",
      amountVnd: 600_000,
      payer: "Tuấn",
      split: all,
    });
    await checkInvariants(c);

    // 1. Hùng bấm "Mình đã chuyển" 200.000 ở 6 tab cùng lúc → đúng 1 lần chuyển được ghi.
    actAs(c, "Hùng");
    let mv = await moneyVersion(c);
    const sent = await race(PARALLEL, () =>
      markSent({
        slug: c.trip.slug,
        toMemberId: c.id["Tuấn"],
        kind: "pay",
        expectedAmountVnd: 200_000,
      }),
    );
    expect(sent.okCount).toBe(1);
    expect(await moneyVersion(c)).toBe(mv + 1);
    const paymentId = (sent.winner as { data: { paymentId: string } }).data.paymentId;
    await checkInvariants(c);

    // 2. Tuấn sửa Bia còn 300.000 ở 6 tab cùng version → 1 ok; Hùng đã chuyển thừa 100.000 → dòng hoàn lại.
    actAs(c, "Tuấn");
    mv = await moneyVersion(c);
    const edit = (amountVnd: number, expectedVersion: number) =>
      race(PARALLEL, () =>
        updateExpense({
          slug: c.trip.slug,
          expenseId: bia,
          expectedVersion,
          title: "Bia",
          amountVnd,
          payerId: c.id["Tuấn"],
          splitMemberIds: idsOf(c, all),
        }),
      );
    expect((await edit(300_000, 1)).okCount).toBe(1);
    expect(await moneyVersion(c)).toBe(mv + 1);
    expect((await line(c, "Tuấn", "Hùng", "refund"))?.remainingVnd).toBe(100_000);
    await checkInvariants(c);

    // 3. Tuấn bấm "Chưa nhận được" 6 lần cùng lúc → 1 ok; lần chuyển bị hủy, dòng hoàn lại biến mất.
    // Lệnh idempotent (đã hủy → ok): mọi lệnh ok, nhưng chỉ một lệnh thật sự hủy (money_version +1, lý do disputed).
    mv = await moneyVersion(c);
    const disputed = await race(PARALLEL, () => disputePayment({ slug: c.trip.slug, paymentId }));
    expect(disputed.okCount).toBe(PARALLEL);
    expect(await moneyVersion(c)).toBe(mv + 1);
    const [{ void_reason }] = await sql<{ void_reason: string }[]>`
      select void_reason from payments where id = ${paymentId}`;
    expect(void_reason).toBe("disputed");
    expect(await line(c, "Tuấn", "Hùng", "refund")).toBeUndefined();
    expect((await line(c, "Hùng", "Tuấn", "pay"))?.remainingVnd).toBe(100_000);
    await checkInvariants(c);

    // 4. Sửa lại 600.000 (version 2) song song → 1 ok.
    expect((await edit(600_000, 2)).okCount).toBe(1);
    expect((await line(c, "Hùng", "Tuấn", "pay"))?.remainingVnd).toBe(200_000);
    await checkInvariants(c);

    // 5. Hùng chuyển lại rồi bấm "Hoàn tác" 6 lần cùng lúc → 1 ok, nợ trở về 200.000.
    actAs(c, "Hùng");
    const again = await race(PARALLEL, () =>
      markSent({
        slug: c.trip.slug,
        toMemberId: c.id["Tuấn"],
        kind: "pay",
        expectedAmountVnd: 200_000,
      }),
    );
    expect(again.okCount).toBe(1);
    const againId = (again.winner as { data: { paymentId: string } }).data.paymentId;
    mv = await moneyVersion(c);
    const undone = await race(PARALLEL, () =>
      voidPayment({ slug: c.trip.slug, paymentId: againId }),
    );
    expect(undone.okCount).toBe(PARALLEL); // idempotent như trên
    expect(await moneyVersion(c)).toBe(mv + 1);
    expect((await line(c, "Hùng", "Tuấn", "pay"))?.remainingVnd).toBe(200_000);
    await checkInvariants(c);

    // 6. Tuấn xóa Bia 6 lần cùng lúc → 1 ok, không còn ai nợ ai.
    actAs(c, "Tuấn");
    const del = await race(PARALLEL, () =>
      deleteExpense({ slug: c.trip.slug, expenseId: bia, expectedVersion: 3 }),
    );
    expect(del.okCount).toBe(1);
    expect((await getTripView(c.trip.slug))!.transfers).toEqual([]);
    await checkInvariants(c);
  });

  it("đua chéo trên một máy: Hùng vừa bấm chuyển (3 tab) vừa sửa khoản của mình → bất biến giữ dù lệnh nào thắng", async () => {
    // Request giả là trạng thái chung của module nên mọi lệnh đua phải cùng một máy (như 2 tab của Hùng).
    const c = await crewByAction(sql, ["Hùng", "Linh", "Tuấn"]);
    created.push(c.trip.tripId);
    const all = ["Hùng", "Linh", "Tuấn"];
    await addExpense(c, {
      by: "Tuấn",
      title: "Bia",
      amountVnd: 900_000,
      payer: "Tuấn",
      split: all,
    });
    const phong = await addExpense(c, {
      by: "Hùng",
      title: "Phòng",
      amountVnd: 300_000,
      payer: "Hùng",
      split: all,
    });
    actAs(c, "Hùng");
    let version = 1;
    for (let round = 1; round <= 6; round += 1) {
      const owe = (await line(c, "Hùng", "Tuấn", "pay"))?.remainingVnd ?? 0;
      const tasks: Promise<{ ok: boolean }>[] = [];
      if (owe > 0) {
        for (let i = 0; i < 3; i += 1) {
          tasks.push(
            markSent({
              slug: c.trip.slug,
              toMemberId: c.id["Tuấn"],
              kind: "pay",
              expectedAmountVnd: owe,
            }),
          );
        }
      }
      const update = updateExpense({
        slug: c.trip.slug,
        expenseId: phong,
        expectedVersion: version,
        title: "Phòng",
        amountVnd: 300_000 + round * 60_000,
        payerId: c.id["Hùng"],
        splitMemberIds: idsOf(c, all),
      });
      const results = await Promise.all([...tasks, update]);
      if ((await update).ok) version += 1;
      expect(results.slice(0, tasks.length).filter((r) => r.ok).length).toBeLessThanOrEqual(1);
      await checkInvariants(c);
    }
  });
});
