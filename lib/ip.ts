import { createHmac } from "node:crypto";

// Lấy IP người gọi cho giới hạn tần suất (kiến trúc D8). Trên Vercel hai header này do nền tảng đặt.
// Không có header (chạy ở máy) → "local". IP chỉ dùng để băm, không lưu, không log.
export function clientIp(headers: Pick<Headers, "get">): string {
  const real = headers.get("x-real-ip")?.trim();
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const raw = real || forwarded;
  return raw ? normalizeIp(raw) : "local";
}

// IPv4 giữ nguyên; IPv4 trong IPv6 (::ffff:a.b.c.d) → IPv4; IPv6 → prefix /64 (một máy đổi được địa chỉ trong /64).
export function normalizeIp(ip: string): string {
  const value = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  if (mapped) return mapped[1];
  if (!value.includes(":")) return value;
  const [head, tail = ""] = value.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = value.includes("::")
    ? [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right]
    : left;
  return `${groups
    .slice(0, 4)
    .map((g) => String(parseInt(g || "0", 16).toString(16)))
    .join(":")}::/64`;
}

export type RateBucket = "create_trip:ip" | "join_member:ip" | "create_device:ip";

// HMAC-SHA256(IP_HASH_SECRET, bucket:ip): 32 byte, khác nhau giữa các bucket.
export function ipKeyHash(bucket: RateBucket, ip: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`${bucket}:${ip}`).digest();
}
