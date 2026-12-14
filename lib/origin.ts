import "server-only";
import { headers } from "next/headers";
import { getEnv } from "@/lib/env";

// Địa chỉ gốc của request hiện tại (link kèo đúng cả trên bản preview của Vercel lẫn khi thử qua LAN).
// Trên Vercel, x-forwarded-host do chính Vercel đặt. Chạy production ngoài Vercel thì không tin header
// (giả được) mà dùng APP_URL (Bước 17, security LOW 5).
export async function requestOrigin(): Promise<string> {
  if (process.env.NODE_ENV === "production" && process.env.VERCEL !== "1") {
    return new URL(getEnv().APP_URL).origin;
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
