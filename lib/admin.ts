import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { callRpc } from "@/lib/db/rpc";
import { adminKey } from "@/lib/env";

// Trang /quan-ly chỉ dành cho chủ dự án (US-38). Repo công khai nên an toàn chỉ dựa vào mã ADMIN_KEY dài, ngẫu nhiên.
export const ADMIN_COOKIE = "gk_admin";
export const ADMIN_DAYS = 30;

const digest = (s: string) => createHash("sha256").update(s).digest();
export const sameKey = (input: string, key: string) => timingSafeEqual(digest(input), digest(key));

const sign = (exp: string, key: string) =>
  createHmac("sha256", key).update(`${ADMIN_COOKIE}:${exp}`).digest("base64url");

// Cookie = hạn dùng + chữ ký bằng ADMIN_KEY: không lưu phiên ở DB, đổi mã là mọi máy phải nhập lại.
export function newAdminToken(key: string, now: number): string {
  const exp = String(now + ADMIN_DAYS * 86_400_000);
  return `${exp}.${sign(exp, key)}`;
}

export function isAdminToken(token: string | undefined, key: string, now: number): boolean {
  const [exp, sig, ...rest] = (token ?? "").split(".");
  if (!exp || !sig || rest.length) return false;
  return sameKey(sig, sign(exp, key)) && now < Number(exp);
}

export type AdminOverview = {
  totals: {
    trips: number;
    closed: number;
    withExpense: number;
    withPayment: number;
    returningCreators: number;
    testTrips: number;
  };
  weeks: { start: string; trips: number }[]; // 8 tuần, tuần này trước
  trips: {
    title: string;
    isTest: boolean;
    createdOn: string;
    stage: "voting" | "closed" | "expense" | "payment";
    members: { name: string; devices: number }[];
  }[];
};

// Kiểm quyền ngay ở chỗ đọc dữ liệu, để trang nào gọi cũng không quên. null = chưa nhập đúng mã.
export async function adminOverview(): Promise<AdminOverview | null> {
  await connection(); // hạn cookie so với giờ hiện tại, không prerender
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  const key = adminKey();
  if (!key || !isAdminToken(token, key, Date.now())) return null;
  const result = await callRpc<AdminOverview>("app_admin_overview", {});
  if (!result.ok) throw new Error(`app_admin_overview: ${result.code}`);
  return { totals: result.totals, weeks: result.weeks, trips: result.trips };
}
