import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectLocalDb, type Sql } from "./helpers/db";
import { fingerprint } from "./helpers/fingerprint";
import { addExpense, crewByAction, type Crew } from "./helpers/expenses";
import { cleanupTrip } from "./helpers/trips";

// Kiến trúc D10: hàm SQL tự kiểm lại thành viên, quyền R9, id thuộc kèo — không dựa vào Server Action.
// Gọi thẳng hàm bằng kết nối DB (bỏ qua lớp TS) với device của từng vai.

let sql: Sql;
const created: string[] = [];
let crew: Crew;
let other: Crew;
let bia: string;

const deviceOf = async (c: Crew, name: string) => {
  const [row] = await sql<{ device_id: string }[]>`
    select device_id from member_devices where trip_id = ${c.trip.tripId} and member_id = ${c.id[name]}`;
  return row.device_id;
};
const shares = (c: Crew, names: string[], each: number) =>
  sql.json(names.map((n) => ({ memberId: c.id[n], amountVnd: each })));

beforeAll(async () => {
  sql = connectLocalDb();
  crew = await crewByAction(sql, ["Hùng", "Linh", "Tuấn", "Khoa"]);
  other = await crewByAction(sql, ["Hùng", "Mai"]);
  created.push(crew.trip.tripId, other.trip.tripId);
  bia = await addExpense(crew, {
    by: "Linh",
    title: "Bia",
    amountVnd: 600_000,
    payer: "Tuấn",
    split: ["Hùng", "Linh", "Tuấn"],
  });
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});

describe("hàm SQL chi tiêu tự kiểm (D10)", () => {
  it("app_update_expense / app_delete_expense: Khoa (không ghi, không trả, không tạo kèo) → FORBIDDEN, DB không đổi", async () => {
    const khoa = await deviceOf(crew, "Khoa");
    const before = await fingerprint(sql, crew.trip.tripId);
    const [u] = await sql<{ r: { ok: boolean; code: string } }[]>`
      select app_update_expense(${crew.trip.tripId}, ${khoa}, ${bia}, 1, 'Bia', 600000,
        ${crew.id["Tuấn"]}, ${shares(crew, ["Hùng", "Linh", "Tuấn"], 200_000)}) as r`;
    expect(u.r).toMatchObject({ ok: false, code: "FORBIDDEN" });
    const [d] = await sql<{ r: { ok: boolean; code: string } }[]>`
      select app_delete_expense(${crew.trip.tripId}, ${khoa}, ${bia}, 1) as r`;
    expect(d.r).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await fingerprint(sql, crew.trip.tripId)).toBe(before);
  });

  it("Σ phần chia ≠ số tiền → VALIDATION (không ném lỗi trigger), DB không đổi", async () => {
    const tuan = await deviceOf(crew, "Tuấn");
    const t = crew.trip.tripId;
    const before = await fingerprint(sql, t);
    const names = ["Hùng", "Linh", "Tuấn"];
    for (const bad of [shares(crew, names, 199_999), shares(crew, names, 200_001)]) {
      const [row] = await sql<{ c: { code: string }; u: { code: string } }[]>`
        select app_create_expense(${t}, ${tuan}, 'X', 600000, ${crew.id["Tuấn"]}, ${bad}) as c,
               app_update_expense(${t}, ${tuan}, ${bia}, 1, 'Bia', 600000, ${crew.id["Tuấn"]}, ${bad}) as u`;
      expect([row.c.code, row.u.code]).toEqual(["VALIDATION", "VALIDATION"]);
    }
    expect(await fingerprint(sql, t)).toBe(before);
  });

  it("máy của kèo khác → NOT_MEMBER cho cả 4 hàm", async () => {
    const mai = await deviceOf(other, "Mai");
    const t = crew.trip.tripId;
    const rows = await sql<{ r: { ok: boolean; code: string } }[]>`
      select app_create_expense(${t}, ${mai}, 'X', 1000, ${crew.id["Hùng"]},
        ${shares(crew, ["Hùng"], 1000)}) as r
      union all select app_update_expense(${t}, ${mai}, ${bia}, 1, 'X', 1000, ${crew.id["Hùng"]},
        ${shares(crew, ["Hùng"], 1000)})
      union all select app_delete_expense(${t}, ${mai}, ${bia}, 1)
      union all select app_mark_changes_seen(${t}, ${mai}, 0)`;
    expect(rows.map((x) => x.r.code)).toEqual([
      "NOT_MEMBER",
      "NOT_MEMBER",
      "NOT_MEMBER",
      "NOT_MEMBER",
    ]);
  });

  it("phần chia có người của kèo khác, hoặc trùng người → TRIP_NOT_FOUND, DB không đổi", async () => {
    const linh = await deviceOf(crew, "Linh");
    const before = await fingerprint(sql, crew.trip.tripId);
    const foreign = sql.json([
      { memberId: crew.id["Hùng"], amountVnd: 300_000 },
      { memberId: other.id["Mai"], amountVnd: 300_000 },
    ]);
    const dup = sql.json([
      { memberId: crew.id["Hùng"], amountVnd: 300_000 },
      { memberId: crew.id["Hùng"], amountVnd: 300_000 },
    ]);
    const rows = await sql<{ r: { ok: boolean; code: string } }[]>`
      select app_create_expense(${crew.trip.tripId}, ${linh}, 'X', 600000, ${crew.id["Hùng"]}, ${foreign}) as r
      union all select app_create_expense(${crew.trip.tripId}, ${linh}, 'X', 600000, ${other.id["Mai"]},
        ${shares(crew, ["Hùng"], 600_000)})
      union all select app_update_expense(${crew.trip.tripId}, ${linh}, ${bia}, 1, 'X', 600000,
        ${crew.id["Hùng"]}, ${dup})`;
    expect(rows.map((x) => x.r.code)).toEqual([
      "TRIP_NOT_FOUND",
      "TRIP_NOT_FOUND",
      "TRIP_NOT_FOUND",
    ]);
    expect(await fingerprint(sql, crew.trip.tripId)).toBe(before);
  });

  it("app_mark_changes_seen không vượt sự kiện mới nhất của kèo và không lùi mốc", async () => {
    const linh = await deviceOf(crew, "Linh");
    const [{ max }] = await sql<{ max: string }[]>`
      select max(id)::text as max from trip_events where trip_id = ${crew.trip.tripId}`;
    await sql`select app_mark_changes_seen(${crew.trip.tripId}, ${linh}, 9000000000000)`;
    const seen = async () =>
      (
        await sql<{ s: string }[]>`
          select expense_events_seen_id::text as s from member_reads where member_id = ${crew.id["Linh"]}`
      )[0].s;
    expect(await seen()).toBe(max);
    await sql`select app_mark_changes_seen(${crew.trip.tripId}, ${linh}, 0)`;
    expect(await seen()).toBe(max);
  });
});
