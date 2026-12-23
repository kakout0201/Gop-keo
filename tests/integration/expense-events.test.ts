import { afterAll, beforeAll, expect, it } from "vitest";
import { loadExpenseEvents } from "@/lib/db/expense-events";
import { connectLocalDb, type Sql } from "./helpers/db";
import { addExpense, crewByAction } from "./helpers/expenses";
import { cleanupTrip } from "./helpers/trips";

let sql: Sql;
const created: string[] = [];
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});

it("lịch sử khoản chi: đúng slug thì có, slug kèo khác với cùng id khoản thì rỗng (IDOR)", async () => {
  const a = await crewByAction(sql, ["Hùng"]);
  const b = await crewByAction(sql, ["Lan"]);
  created.push(a.trip.tripId, b.trip.tripId);
  const id = await addExpense(b, {
    by: "Lan",
    title: "Bia",
    amountVnd: 100_000,
    payer: "Lan",
    split: ["Lan"],
  });
  expect((await loadExpenseEvents(b.trip.slug, id)).map((e) => e.kind)).toEqual([
    "expense_created",
  ]);
  expect(await loadExpenseEvents(a.trip.slug, id)).toEqual([]);
});
