import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { updateExpense } from "@/lib/actions/expenses";
import { markSent } from "@/lib/actions/payments";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, addExpense, crewByAction, idsOf } from "./helpers/expenses";
import { cleanupTrip } from "./helpers/trips";

// I-28 (05-test-plan §3): 2 lệnh updateExpense song song cùng expectedVersion → đúng 1 thành công, 1 STALE;
// expense_shares khớp bản thắng. Hàm SQL khóa theo kèo và kiểm lại version bên trong (kiến trúc D10).
// Hai lệnh đi từ cùng một máy (request giả là trạng thái chung của module): như một người bấm lưu ở 2 tab.

let sql: Sql;
const created: string[] = [];

beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});

describe("I-28 đồng thời updateExpense", () => {
  it("I-28 2 lệnh song song cùng expectedVersion → đúng 1 ok, 1 STALE; expense_shares khớp bản thắng", async () => {
    const c = await crewByAction(sql, ["Hùng", "Linh", "Tuấn"]);
    created.push(c.trip.tripId);
    const bia = await addExpense(c, {
      by: "Tuấn",
      title: "Bia",
      amountVnd: 600_000,
      payer: "Tuấn",
      split: ["Hùng", "Linh", "Tuấn"],
    });

    // Lặp vài vòng để tăng khả năng hai lệnh thật sự chồng nhau.
    for (let round = 1; round <= 3; round += 1) {
      const [mvBefore] = await sql<{ v: number }[]>`
        select money_version::int as v from trips where id = ${c.trip.tripId}`;
      const [eventsBefore] = await sql<{ n: number }[]>`
        select count(*)::int as n from trip_events where trip_id = ${c.trip.tripId} and kind = 'expense_updated'`;

      const variants = [
        { amountVnd: 900_000, split: ["Hùng", "Linh", "Tuấn"], each: 300_000 },
        { amountVnd: 800_000, split: ["Hùng", "Tuấn"], each: 400_000 },
      ];
      actAs(c, "Tuấn");
      const results = await Promise.all(
        variants.map((v) =>
          updateExpense({
            slug: c.trip.slug,
            expenseId: bia,
            expectedVersion: round,
            title: "Bia",
            amountVnd: v.amountVnd,
            payerId: c.id["Tuấn"],
            splitMemberIds: idsOf(c, v.split),
          }),
        ),
      );

      const codes = results.map((r) => (r.ok ? "ok" : r.error.code));
      expect(codes.sort(), `vòng ${round}`).toEqual(["STALE", "ok"]);
      const winnerIndex = results.findIndex((r) => r.ok);
      const winner = variants[winnerIndex];
      const okResult = results[winnerIndex];
      expect(okResult).toEqual({ ok: true, data: { expenseId: bia, version: round + 1 } });

      // Bên thua nhận khoản hiện tại = bản thắng.
      const loser = results[1 - winnerIndex];
      const current = (loser.ok ? {} : loser.error.details?.current) as {
        amountVnd: number;
        version: number;
        splitMemberIds: string[];
      };
      expect(current).toMatchObject({ amountVnd: winner.amountVnd, version: round + 1 });
      expect([...current.splitMemberIds].sort()).toEqual(idsOf(c, winner.split).sort());

      const [row] = await sql<{ amount: number; version: number }[]>`
        select amount_vnd::int as amount, version from expenses where id = ${bia}`;
      expect(row).toEqual({ amount: winner.amountVnd, version: round + 1 });
      const shares = await sql<{ member_id: string; amount_vnd: number }[]>`
        select member_id, amount_vnd::int as amount_vnd from expense_shares where expense_id = ${bia}`;
      expect(Object.fromEntries(shares.map((s) => [s.member_id, s.amount_vnd]))).toEqual(
        Object.fromEntries(idsOf(c, winner.split).map((id) => [id, winner.each])),
      );

      const [mvAfter] = await sql<{ v: number }[]>`
        select money_version::int as v from trips where id = ${c.trip.tripId}`;
      expect(mvAfter.v).toBe(mvBefore.v + 1);
      const [eventsAfter] = await sql<{ n: number }[]>`
        select count(*)::int as n from trip_events where trip_id = ${c.trip.tripId} and kind = 'expense_updated'`;
      expect(eventsAfter.n).toBe(eventsBefore.n + 1);
    }
  });
});

// I-27: 2 lệnh markSent song song cho cùng dòng Khoa → Tuấn → đúng 1 payment, lệnh kia STALE hoặc NOTHING_TO_PAY;
// money_version tăng đúng 1. Hàm app_mark_sent khóa theo kèo và kiểm lại money_version.
describe("I-27 đồng thời markSent", () => {
  it("I-27 2 lệnh song song cùng dòng → đúng 1 payment, money_version +1", async () => {
    const c = await crewByAction(sql, ["Hùng", "Tuấn", "Khoa"]);
    created.push(c.trip.tripId);
    await addExpense(c, {
      by: "Tuấn",
      title: "Bia",
      amountVnd: 600_000,
      payer: "Tuấn",
      split: ["Hùng", "Tuấn", "Khoa"],
    });
    const [mvBefore] = await sql<{ v: number }[]>`
      select money_version::int as v from trips where id = ${c.trip.tripId}`;
    actAs(c, "Khoa");
    const input = {
      slug: c.trip.slug,
      toMemberId: c.id["Tuấn"],
      kind: "pay" as const,
      expectedAmountVnd: 200_000,
    };
    const results = await Promise.all([markSent(input), markSent(input)]);
    const codes = results.map((r) => (r.ok ? "ok" : r.error.code));
    expect(codes.filter((c) => c === "ok")).toHaveLength(1);
    expect(["STALE", "NOTHING_TO_PAY"]).toContain(codes.find((c) => c !== "ok"));

    const rows = await sql<{ amount_vnd: number }[]>`
      select amount_vnd::int from payments where trip_id = ${c.trip.tripId}`;
    expect(rows).toEqual([{ amount_vnd: 200_000 }]);
    const [mvAfter] = await sql<{ v: number }[]>`
      select money_version::int as v from trips where id = ${c.trip.tripId}`;
    expect(mvAfter.v).toBe(mvBefore.v + 1);
  });
});
