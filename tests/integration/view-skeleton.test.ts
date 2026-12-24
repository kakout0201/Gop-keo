import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEVICE_COOKIE, hashToken } from "@/lib/device";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, createTrip, deleteTrip, type Sql, type TripFixture } from "./helpers/db";
import { newDevice, putCookie } from "./helpers/request";

let sql: Sql;
let trip: TripFixture;
let slug: string;
let creatorToken: string;

beforeAll(async () => {
  sql = connectLocalDb();
  trip = await createTrip(sql, ["Hùng", "Linh", "Tuấn", "Thảo"]);
  [{ slug }] = await sql<{ slug: string }[]>`select slug from trips where id = ${trip.tripId}`;
  // Helper tạo mọi người trong một transaction, cùng giờ với kèo (= tên có sẵn, R13). Linh là người vào sau.
  await sql`update members set created_at = created_at + interval '1 second' where id = ${trip.memberIds[1]}`;
  // Gắn một token biết trước cho thiết bị của người tạo để giả lập "máy của Hùng".
  creatorToken = randomBytes(32).toString("base64url");
  await sql`update devices set token_hash = ${hashToken(creatorToken)} where id = ${trip.deviceId}`;
  await sql`
    insert into payout_accounts (member_id, trip_id, bank_bin, account_number, account_name, saved_from_claimed_device)
    values (${trip.memberIds[0]}, ${trip.tripId}, '970422', '000011112222', 'NGUYEN VAN HUNG', false)`;
});
afterAll(async () => {
  await deleteTrip(sql, trip);
  await sql.end();
});
beforeEach(() => newDevice());

describe("TripView khung (slice 02a)", () => {
  it("slug sai định dạng hoặc không tồn tại → null", async () => {
    expect(await getTripView("ngan")).toBeNull();
    expect(await getTripView("ZZZZZZZZZZZZZZZZ")).toBeNull();
  });

  it("người chưa chọn tên: không có me, không có số TK, không có token/device id", async () => {
    const view = await getTripView(slug);
    expect(view).not.toBeNull();
    expect(view!.viewer).toEqual({ memberId: null, isCreator: false, isOriginDevice: false });
    expect(view!.me).toBeNull();
    expect(view!.accounts).toEqual({});
    expect(view!.members.map((m) => [m.name, m.initials, m.colorIndex])).toEqual([
      ["Hùng", "H", 0],
      ["Linh", "L", 1],
      ["Tuấn", "T", 2],
      ["Thảo", "Th", 3],
    ]);
    expect(view!.members[0].isNew).toBe(false); // người tạo không bao giờ "mới"
    expect(view!.members[1].isNew).toBe(true);
    const json = JSON.stringify(view);
    expect(json).not.toContain(trip.deviceId);
    expect(json).not.toContain("000011112222");
    expect(json).not.toContain("token");
  });

  it("máy của người tạo: viewer là Hùng, có me với giá trị mặc định", async () => {
    putCookie(DEVICE_COOKIE, creatorToken);
    const view = await getTripView(slug);
    expect(view!.viewer).toEqual({
      memberId: trip.memberIds[0],
      isCreator: true,
      isOriginDevice: true,
    });
    // Chưa vote (kèo trống) → chấm đỏ tab Kèo (slice 02b).
    expect(view!.me).toMatchObject({
      toPay: [],
      dots: { keo: true, chiTieu: false, traTien: false },
    });
    expect(JSON.stringify(view)).not.toContain(trip.deviceId);
  });

  it("hoạt động: bỏ dòng có payload lạ, chữ đúng cho dòng hợp lệ", async () => {
    await sql`
      insert into trip_events (trip_id, actor_member_id, kind, payload) values
        (${trip.tripId}, ${trip.memberIds[1]}, 'member_joined', '{}'),
        (${trip.tripId}, ${trip.memberIds[0]}, 'account_saved', ${sql.json({ bankName: "MB Bank" })}),
        (${trip.tripId}, ${trip.memberIds[0]}, 'expense_created', '{"after":{"title":1}}')`;
    const view = await getTripView(slug);
    expect(view!.activity.map((a) => a.text)).toEqual([
      "Hùng vừa lưu tài khoản nhận tiền (MB Bank)",
      "Linh vào kèo",
    ]);
  });
});
