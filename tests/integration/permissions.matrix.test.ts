import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectLocalDb, createTrip, deleteTrip, type Sql, type TripFixture } from "./helpers/db";
import { fingerprint } from "./helpers/fingerprint";

// Ma trận quyền (05-test-plan §3b): mỗi action × vai N (ngoài/chưa chọn tên) / K (không đủ quyền) / Đ (đủ quyền).
// Slice 02a dựng khung; mỗi slice sau NỐI dòng của action mình vào cuối MATRIX. Slice 06 bật kiểm đủ 18 action.
export type Role = "N" | "K" | "Đ";
export type MatrixRow = {
  action: string;
  role: Role;
  expect: string; // "ok" hoặc mã lỗi
  run: (ctx: { sql: Sql; trip: TripFixture }) => Promise<{ ok: boolean; error?: { code: string } }>;
};

export const MATRIX: MatrixRow[] = [];

let sql: Sql;
let trip: TripFixture;
beforeAll(async () => {
  sql = connectLocalDb();
  trip = await createTrip(sql, ["Hùng", "Linh"]);
});
afterAll(async () => {
  await deleteTrip(sql, trip);
  await sql.end();
});

describe("khung ma trận quyền", () => {
  it("dấu vân DB ổn định khi không có gì đổi, đổi khi có dòng mới", async () => {
    const a = await fingerprint(sql, trip.tripId);
    expect(await fingerprint(sql, trip.tripId)).toBe(a);
    await sql`insert into trip_events (trip_id, actor_member_id, kind) values (${trip.tripId}, ${trip.memberIds[0]}, 'trip_updated')`;
    expect(await fingerprint(sql, trip.tripId)).not.toBe(a);
  });

  it.each(MATRIX.map((r) => [`${r.action} · ${r.role} → ${r.expect}`, r] as const))(
    "%s",
    async (_, row) => {
      const before = await fingerprint(sql, trip.tripId);
      const result = await row.run({ sql, trip });
      expect(result.ok ? "ok" : result.error?.code).toBe(row.expect);
      if (!result.ok) expect(await fingerprint(sql, trip.tripId)).toBe(before);
    },
  );
});
