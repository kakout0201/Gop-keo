import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createExpense, updateExpense } from "@/lib/actions/expenses";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, crewByAction, idsOf, type Crew } from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { cleanupTrip } from "./helpers/trips";

// Slice 07 — "Nhập số riêng" (PRD R3a, 04-contracts §3.4, 05-test-plan I-30..I-33, AC-09.6..09.8).

let sql: Sql;
const created: string[] = [];
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});
beforeEach(() => newDevice());

async function crew(names: readonly string[]): Promise<Crew> {
  const c = await crewByAction(sql, names);
  created.push(c.trip.tripId);
  return c;
}

type Result = { ok: boolean; error?: { code: string; message: string; details?: unknown } };
const code = (r: Result) => (r.ok ? "ok" : r.error!.code);

async function rows(expenseId: string) {
  const r = await sql<{ member_id: string; amount_vnd: number; fixed: boolean }[]>`
    select member_id, amount_vnd::int as amount_vnd, fixed from expense_shares where expense_id = ${expenseId}`;
  return Object.fromEntries(r.map((x) => [x.member_id, [x.amount_vnd, x.fixed]]));
}

const NAMES = ["Hùng", "Linh", "Tuấn", "Mai", "Nam"] as const;

describe("Nhập số riêng (R3a)", () => {
  it("I-30 Tuấn 2 suất bia 200.000, còn 400.000 chia đều 4; cột fixed đúng; lịch sử có fixed; số dư theo amount_vnd", async () => {
    const c = await crew(NAMES);
    actAs(c, "Hùng");
    const r = await createExpense({
      slug: c.trip.slug,
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Hùng"],
      splitMemberIds: idsOf(c, NAMES),
      fixedShares: [{ memberId: c.id["Tuấn"], amountVnd: 200_000 }],
    });
    expect(code(r)).toBe("ok");
    const id = r.ok ? r.data.expenseId : "";
    expect(await rows(id)).toEqual({
      [c.id["Hùng"]]: [100_000, false],
      [c.id["Linh"]]: [100_000, false],
      [c.id["Tuấn"]]: [200_000, true],
      [c.id["Mai"]]: [100_000, false],
      [c.id["Nam"]]: [100_000, false],
    });
    const [ev] = await sql<
      { payload: { after: { shares: { memberId: string; fixed: boolean }[] } } }[]
    >`
      select payload from trip_events where expense_id = ${id} and kind = 'expense_created'`;
    expect(ev.payload.after.shares.find((s) => s.memberId === c.id["Tuấn"])!.fixed).toBe(true);
    expect(ev.payload.after.shares.filter((s) => s.fixed)).toHaveLength(1);

    const view = await getTripView(c.trip.slug);
    const exp = view!.expenses.find((e) => e.id === id)!;
    expect(exp.shares.filter((s) => s.fixed).map((s) => s.memberId)).toEqual([c.id["Tuấn"]]);
    // Hùng trả 600.000, phần mình 100.000 → +500.000; Tuấn −200.000.
    const bal = Object.fromEntries(view!.balances.map((b) => [b.memberId, b.balanceVnd]));
    expect(bal[c.id["Hùng"]]).toBe(500_000);
    expect(bal[c.id["Tuấn"]]).toBe(-200_000);
  });

  it("I-31 số riêng không khớp → VALIDATION kèm câu dễ hiểu, DB không đổi; số riêng cho người ngoài danh sách chia → VALIDATION", async () => {
    const c = await crew(NAMES);
    actAs(c, "Hùng");
    const base = {
      slug: c.trip.slug,
      title: "Phòng",
      amountVnd: 300_000,
      payerId: c.id["Hùng"],
      splitMemberIds: idsOf(c, ["Hùng", "Linh"]),
    };
    const before = await fingerprint(sql, c.trip.tripId);
    const over = await createExpense({
      ...base,
      fixedShares: [
        { memberId: c.id["Hùng"], amountVnd: 200_000 },
        { memberId: c.id["Linh"], amountVnd: 200_000 },
      ],
    });
    expect(code(over)).toBe("VALIDATION");
    expect(over.ok ? "" : over.error.message).toMatch(
      /^Các phần đã nhập cộng lại 400\.000\s₫, nhiều hơn số tiền 300\.000\s₫\.$/,
    );
    const zero = await createExpense({
      ...base,
      fixedShares: [{ memberId: c.id["Hùng"], amountVnd: 300_000 }],
    });
    expect(zero.ok ? "" : zero.error.message).toMatch(/không còn để chia cho Linh/);
    const short = await createExpense({
      ...base,
      fixedShares: [
        { memberId: c.id["Hùng"], amountVnd: 100_000 },
        { memberId: c.id["Linh"], amountVnd: 100_000 },
      ],
    });
    expect(short.ok ? "" : short.error.message).toMatch(/còn thiếu 100\.000\s₫/);
    for (const bad of [
      [{ memberId: c.id["Mai"], amountVnd: 1_000 }], // không được chia
      [
        { memberId: c.id["Hùng"], amountVnd: 1_000 },
        { memberId: c.id["Hùng"], amountVnd: 2_000 },
      ], // trùng
      [{ memberId: c.id["Hùng"], amountVnd: 0 }],
      [{ memberId: c.id["Hùng"], amountVnd: 1.5 }],
    ]) {
      expect(code(await createExpense({ ...base, fixedShares: bad }))).toBe("VALIDATION");
    }
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);
  });

  it("I-32 sửa: thêm rồi bỏ số riêng; STALE trả fixedShares hiện tại để form hiện lại", async () => {
    const c = await crew(NAMES);
    actAs(c, "Hùng");
    const created = await createExpense({
      slug: c.trip.slug,
      title: "Bia",
      amountVnd: 500_000,
      payerId: c.id["Hùng"],
      splitMemberIds: idsOf(c, NAMES),
    });
    const id = created.ok ? created.data.expenseId : "";
    const edit = (version: number, fixedShares?: { memberId: string; amountVnd: number }[]) =>
      updateExpense({
        slug: c.trip.slug,
        expenseId: id,
        expectedVersion: version,
        title: "Bia",
        amountVnd: 500_000,
        payerId: c.id["Hùng"],
        splitMemberIds: idsOf(c, NAMES),
        ...(fixedShares ? { fixedShares } : {}),
      });
    expect(code(await edit(1, [{ memberId: c.id["Mai"], amountVnd: 100_000 }]))).toBe("ok");
    expect((await rows(id))[c.id["Mai"]]).toEqual([100_000, true]);

    const stale = await edit(1);
    expect(code(stale)).toBe("STALE");
    const current = (stale.ok ? null : stale.error.details) as {
      current: { fixedShares: { memberId: string; amountVnd: number }[] };
    };
    expect(current.current.fixedShares).toEqual([{ memberId: c.id["Mai"], amountVnd: 100_000 }]);

    expect(code(await edit(2))).toBe("ok");
    expect(Object.values(await rows(id)).every(([, fixed]) => fixed === false)).toBe(true);
    const evs = await sql<{ payload: { before: unknown; after: unknown } }[]>`
      select payload from trip_events where expense_id = ${id} and kind = 'expense_updated' order by id`;
    expect(evs).toHaveLength(2);
  });

  it("I-33 IDOR: số riêng gắn id thành viên kèo khác → VALIDATION (không thuộc danh sách chia), DB không đổi", async () => {
    const a = await crew(["Hùng", "Linh"]);
    const b = await crew(["Hùng", "Mai"]);
    actAs(a, "Hùng");
    const before = await fingerprint(sql, a.trip.tripId);
    const r = await createExpense({
      slug: a.trip.slug,
      title: "Bia",
      amountVnd: 100_000,
      payerId: a.id["Hùng"],
      splitMemberIds: idsOf(a, ["Hùng", "Linh"]),
      fixedShares: [{ memberId: b.id["Mai"], amountVnd: 10_000 }],
    });
    expect(code(r)).toBe("VALIDATION");
    // Cả danh sách chia lẫn số riêng đều là người kèo B → TRIP_NOT_FOUND, không lộ kèo B.
    const r2 = await createExpense({
      slug: a.trip.slug,
      title: "Bia",
      amountVnd: 100_000,
      payerId: a.id["Hùng"],
      splitMemberIds: [b.id["Mai"]],
      fixedShares: [{ memberId: b.id["Mai"], amountVnd: 100_000 }],
    });
    expect(code(r2)).toBe("TRIP_NOT_FOUND");
    expect(await fingerprint(sql, a.trip.tripId)).toBe(before);
  });
});
