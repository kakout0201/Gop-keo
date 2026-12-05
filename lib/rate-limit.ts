import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { clientIp, ipKeyHash, type RateBucket } from "@/lib/ip";

export type RateWindow = { seconds: number; max: number };

// Mức giới hạn (PRD §6, kiến trúc D8). Mức theo IP để rộng vì 4G dùng chung IP.
export const RATE_LIMITS: Record<RateBucket, RateWindow[]> = {
  "create_trip:ip": [
    { seconds: 3_600, max: 10 },
    { seconds: 86_400, max: 50 },
  ],
  "join_member:ip": [{ seconds: 3_600, max: 30 }],
  "create_device:ip": [
    { seconds: 3_600, max: 30 },
    { seconds: 86_400, max: 100 },
  ],
};

export const toBytea = (buffer: Buffer) => `\\x${buffer.toString("hex")}`;

export async function currentIpKey(bucket: RateBucket): Promise<Buffer> {
  return ipKeyHash(bucket, clientIp(await headers()), getEnv().IP_HASH_SECRET);
}

// Đếm + chèn trong 1 giao dịch ở DB (hàm app_rate_limit_hit). Trả số giây nên đợi khi vượt.
export async function rateLimit(
  bucket: RateBucket,
): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const { data, error } = await db().rpc("app_rate_limit_hit", {
    p_bucket: bucket,
    p_key_hash: toBytea(await currentIpKey(bucket)),
    p_windows: RATE_LIMITS[bucket],
  });
  if (error) throw error;
  const result = data as { ok: boolean; retry_after_sec?: number };
  return result.ok ? { ok: true } : { ok: false, retryAfterSec: result.retry_after_sec ?? 3_600 };
}
