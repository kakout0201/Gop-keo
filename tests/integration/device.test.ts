import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEVICE_COOKIE, ensureDevice, getDevice } from "@/lib/device";
import { connectLocalDb, type Sql } from "./helpers/db";
import {
  cookieOptions,
  cookieValue,
  newDevice,
  randomIp,
  setIp,
  useCookie,
} from "./helpers/request";

let sql: Sql;
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  await sql.end();
});
beforeEach(() => newDevice());

describe("cookie thiết bị (kiến trúc D1) + helper request giả", () => {
  it("máy mới: getDevice null, không đặt cookie", async () => {
    expect(await getDevice()).toBeNull();
    expect(cookieValue(DEVICE_COOKIE)).toBeUndefined();
  });

  it("ensureDevice tạo thiết bị, đặt cookie HttpOnly/Secure/Lax 400 ngày; DB chỉ lưu sha256", async () => {
    const first = await ensureDevice();
    expect(first).toMatchObject({ ok: true, created: true });
    const token = cookieValue(DEVICE_COOKIE)!;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(cookieOptions(DEVICE_COOKIE)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 400 * 24 * 60 * 60,
    });
    const again = await ensureDevice();
    expect(again).toEqual({ ok: true, deviceId: first.ok ? first.deviceId : "", created: false });
    expect(await getDevice()).toEqual({ id: first.ok ? first.deviceId : "" });
    const [row] = await sql<{ n: number }[]>`
      select count(*)::int as n from devices where encode(token_hash, 'escape') like ${"%" + token + "%"}`;
    expect(row.n).toBe(0);
  });

  it("cookie sai định dạng hoặc không có trong DB → coi như chưa có thiết bị", async () => {
    useCookie(DEVICE_COOKIE, "khong-hop-le");
    expect(await getDevice()).toBeNull();
    useCookie(DEVICE_COOKIE, "A".repeat(43));
    expect(await getDevice()).toBeNull();
  });

  it("I-26 (hạ tầng): 30 thiết bị mới cùng IP trong 1 giờ → lần 31 RATE_LIMITED, không thêm dòng devices; có cookie thì không bị đếm; IP khác vẫn được", async () => {
    const ip = randomIp();
    let lastToken = "";
    for (let i = 0; i < 30; i += 1) {
      newDevice(ip);
      expect((await ensureDevice()).ok).toBe(true);
      lastToken = cookieValue(DEVICE_COOKIE)!;
    }
    const [before] = await sql<{ n: number }[]>`select count(*)::int as n from devices`;
    newDevice(ip);
    expect(await ensureDevice()).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    const [after] = await sql<{ n: number }[]>`select count(*)::int as n from devices`;
    expect(after.n).toBe(before.n);
    newDevice(ip);
    useCookie(DEVICE_COOKIE, lastToken);
    expect(await ensureDevice()).toMatchObject({ ok: true, created: false });
    setIp(randomIp());
    useCookie(DEVICE_COOKIE, "");
    expect(await ensureDevice()).toMatchObject({ ok: true, created: true });
  });
});
