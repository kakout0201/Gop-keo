import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { openAdmin } from "@/lib/actions/admin";
import { deleteExpense } from "@/lib/actions/expenses";
import { ADMIN_COOKIE, adminOverview, newAdminToken } from "@/lib/admin";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, addExpense, crewByAction } from "./helpers/expenses";
import { cookieOptions, cookieValue, newDevice, putCookie } from "./helpers/request";
import { cleanupTrip, tripByAction } from "./helpers/trips";

// US-38 — trang /quan-ly (06-acceptance AC-38).
const KEY = "quan-tri-test-".padEnd(43, "x");
let sql: Sql;
const created: string[] = [];

beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});
beforeEach(() => {
  newDevice();
  process.env.ADMIN_KEY = KEY;
});
afterEach(() => {
  delete process.env.ADMIN_KEY;
});

const submit = (key: string) => {
  const form = new FormData();
  form.set("key", key);
  // redirect() và notFound() của Next đều ném lỗi có digest.
  return openAdmin(form).then(
    () => "ok",
    (e: { digest?: string }) => e.digest ?? String(e),
  );
};
const signIn = () => putCookie(ADMIN_COOKIE, newAdminToken(KEY, Date.now()));

describe("I-67 vào trang quản lý", () => {
  it("sai mã, chưa đặt mã → 404, không có cookie, không đọc được số", async () => {
    for (const key of ["", "sai", `${KEY}x`]) expect(await submit(key)).toContain("404");
    delete process.env.ADMIN_KEY;
    expect(await submit(KEY)).toContain("404");
    expect(cookieValue(ADMIN_COOKIE)).toBeUndefined();
    signIn(); // cookie còn mà chủ dự án đã bỏ mã
    expect(await adminOverview()).toBeNull();
  });

  it("không cookie hoặc cookie giả → không trả gì", async () => {
    expect(await adminOverview()).toBeNull();
    putCookie(ADMIN_COOKIE, newAdminToken("m".repeat(43), Date.now()));
    expect(await adminOverview()).toBeNull();
  });

  it("đúng mã → cookie HttpOnly, Secure, chỉ gửi ở /quan-ly", async () => {
    expect(await submit(` ${KEY} `)).toContain("/quan-ly");
    expect(cookieOptions(ADMIN_COOKIE)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/quan-ly",
      maxAge: 30 * 86_400,
    });
    expect(await adminOverview()).not.toBeNull();
  });
});

describe("I-68 số liệu trang quản lý", () => {
  const read = async () => {
    signIn();
    return (await adminOverview())!;
  };

  it("đếm kèo, giai đoạn, người quay lại; kèo 'Test' không tính; không lộ tiền, số TK, link kèo", async () => {
    const before = (await read()).totals;
    const crew = await crewByAction(sql, ["Hùng", "Khoa"]); // đã chốt
    created.push(crew.trip.tripId);
    const expenseId = await addExpense(crew, {
      by: "Hùng",
      title: "Homestay bí mật",
      amountVnd: 654_321,
      payer: "Hùng",
      split: ["Hùng", "Khoa"],
    });
    const test = await tripByAction(sql, { title: "test chốt kèo" });
    created.push(test.tripId);

    const now = await read();
    expect(now.totals).toEqual({
      ...before,
      trips: before.trips + 1,
      closed: before.closed + 1,
      withExpense: before.withExpense + 1,
      testTrips: before.testTrips + 1,
    });
    expect(now.weeks).toHaveLength(8);
    expect(now.trips.length).toBeLessThanOrEqual(100);
    expect(now.trips[0]).toMatchObject({ title: "test chốt kèo", isTest: true, stage: "voting" });
    const mine = now.trips[1];
    expect(mine).toMatchObject({ isTest: false, stage: "expense" });
    expect(mine.members).toEqual([
      { name: "Hùng", devices: 1 },
      { name: "Khoa", devices: 1 },
    ]);
    const text = JSON.stringify(now);
    expect(text).not.toContain(crew.trip.slug);
    expect(text).not.toContain(crew.trip.tripId);
    expect(text).not.toMatch(/654321|Homestay bí mật/);

    // Khoản đã xóa không còn tính là "có khoản chi".
    actAs(crew, "Hùng");
    await deleteExpense({ slug: crew.trip.slug, expenseId, expectedVersion: 1 });
    expect((await read()).trips[1].stage).toBe("closed");

    // Cùng máy tạo kèo thứ hai: một người quay lại. Kèo thử không làm tăng.
    await sql`update trips set created_by_device_id =
      (select created_by_device_id from trips where id = ${crew.trip.tripId}) where id = ${test.tripId}`;
    expect((await read()).totals.returningCreators).toBe(before.returningCreators);
    await sql`update trips set title = 'Đà Lạt' where id = ${test.tripId}`;
    expect((await read()).totals.returningCreators).toBe(before.returningCreators + 1);
  });
});
