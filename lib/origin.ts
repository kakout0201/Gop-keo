import "server-only";
import { headers } from "next/headers";

// Địa chỉ gốc của request hiện tại (link kèo đúng cả trên bản preview của Vercel lẫn khi thử qua LAN).
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
