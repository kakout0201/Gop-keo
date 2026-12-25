import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { currentIpKey, RATE_LIMITS, toBytea } from "@/lib/rate-limit";

// Danh tính = cookie thiết bị (kiến trúc D1). DB chỉ lưu sha256(token).
export const DEVICE_COOKIE = "gk_device";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

// Secure khi chạy https (Vercel, kể cả khi APP_URL cấu hình sai); dev qua LAN là http nên không đặt được.
export const secureCookies = () =>
  process.env.VERCEL === "1" || getEnv().APP_URL.startsWith("https://");

export function hashToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

export function isValidToken(token: string | undefined): token is string {
  return !!token && /^[A-Za-z0-9_-]{43}$/.test(token); // 32 byte base64url
}

// Thiết bị của request, nếu đã có cookie hợp lệ. Không tạo gì (mở link chỉ để xem không đặt cookie).
export async function getDevice(): Promise<{ id: string } | null> {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!isValidToken(token)) return null;
  const { data, error } = await db()
    .from("devices")
    .select("id")
    .eq("token_hash", toBytea(hashToken(token)))
    .maybeSingle();
  if (error) throw error;
  return data ? { id: data.id as string } : null;
}

// Dùng trong các action tạo cookie (createTrip, claimMember, joinAsNewMember). Có cookie hợp lệ → không đếm giới hạn.
export async function ensureDevice(): Promise<
  | { ok: true; deviceId: string; created: boolean }
  | { ok: false; code: "RATE_LIMITED"; retryAfterSec: number }
> {
  const existing = await getDevice();
  if (existing) return { ok: true, deviceId: existing.id, created: false };

  const token = randomBytes(32).toString("base64url");
  const { data, error } = await db().rpc("app_create_device", {
    p_token_hash: toBytea(hashToken(token)),
    p_ip_key_hash: toBytea(await currentIpKey("create_device:ip")),
    p_windows: RATE_LIMITS["create_device:ip"],
  });
  if (error) throw error;
  const result = data as { ok: boolean; device_id?: string; retry_after_sec?: number };
  if (!result.ok || !result.device_id) {
    return { ok: false, code: "RATE_LIMITED", retryAfterSec: result.retry_after_sec ?? 3_600 };
  }

  (await cookies()).set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
  return { ok: true, deviceId: result.device_id, created: true };
}
