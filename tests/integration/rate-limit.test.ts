import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { rateLimit } from "@/lib/rate-limit";
import { connectLocalDb, type Sql } from "./helpers/db";
import { newDevice, randomIp } from "./helpers/request";

let sql: Sql;
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  await sql.end();
});
beforeEach(() => newDevice());

describe("giới hạn tần suất theo IP (kiến trúc D8)", () => {
  it("I-20 (hạ tầng): create_trip:ip 10 lần/giờ → lần 11 bị chặn; IP khác vẫn được", async () => {
    const ip = randomIp();
    newDevice(ip);
    for (let i = 0; i < 10; i += 1) expect(await rateLimit("create_trip:ip")).toEqual({ ok: true });
    expect(await rateLimit("create_trip:ip")).toEqual({ ok: false, retryAfterSec: 3_600 });
    newDevice(randomIp());
    expect(await rateLimit("create_trip:ip")).toEqual({ ok: true });
  });

  it("I-21 (hạ tầng): 12 lệnh song song cùng IP → đúng 10 lệnh qua", async () => {
    newDevice(randomIp());
    const results = await Promise.all(
      Array.from({ length: 12 }, () => rateLimit("create_trip:ip")),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(10);
  });

  it("bucket khác nhau đếm riêng; bảng chỉ có hash 32 byte, không có IP gốc", async () => {
    const ip = randomIp();
    newDevice(ip);
    for (let i = 0; i < 10; i += 1) await rateLimit("create_trip:ip");
    expect(await rateLimit("join_member:ip")).toEqual({ ok: true });
    const rows = await sql<{ t: string }[]>`select t::text from rate_limit_hits t`;
    expect(rows.some((r) => r.t.includes(ip))).toBe(false);
    const [len] = await sql<{ n: number }[]>`
      select count(*)::int as n from rate_limit_hits where octet_length(key_hash) <> 32`;
    expect(len.n).toBe(0);
  });
});
