import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { tripMeta } from "@/lib/trip-meta";
import { connectLocalDb, type Sql } from "./helpers/db";
import { addExpense, crewByAction } from "./helpers/expenses";
import { cleanupTrip } from "./helpers/trips";

vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  cacheLife: () => {},
  cacheTag: () => {},
}));

let sql: Sql;
const created: string[] = [];
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});

// Thẻ và ảnh xem trước (OG) là công khai với ai có link: chỉ được lấy từ ba trường này.
it("tripMeta chỉ có tên kèo, người rủ, trạng thái; không tiền, không số TK, không giá/tên chỗ", async () => {
  const crew = await crewByAction(sql, ["Hùng", "Tuấn"]);
  const { tripId, slug } = crew.trip;
  created.push(tripId);
  await addExpense(crew, {
    by: "Hùng",
    title: "Tiền phòng",
    amountVnd: 876_543,
    payer: "Hùng",
    split: ["Hùng", "Tuấn"],
  });
  const open = await tripMeta(slug);
  expect(Object.keys(open!).sort()).toEqual(["creatorName", "status", "title"]);
  expect(open).toMatchObject({ creatorName: "Hùng", status: "Đang chốt ngày & chỗ" });
  expect(JSON.stringify(open)).not.toMatch(/876|₫|Tiền phòng/);

  await sql`update trips set status = 'closed', closed_at = now(),
    closed_date_option_id = (select id from date_options where trip_id = ${tripId} order by start_date limit 1)
    where id = ${tripId}`;
  expect((await tripMeta(slug))!.status).toMatch(/^Đã chốt (T\d|CN).* \d{1,2}\/\d{1,2}$/);
  expect(await tripMeta("khong-hop-le")).toBeNull();
});
