"use server";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ADMIN_COOKIE, ADMIN_DAYS, newAdminToken, sameKey } from "@/lib/admin";
import { secureCookies } from "@/lib/device";
import { adminKey } from "@/lib/env";

// Nhập mã quản trị (US-38). Không đếm số lần sai: mã ≥ 32 ký tự ngẫu nhiên không dò được.
export async function openAdmin(form: FormData): Promise<void> {
  const input = form.get("key");
  const key = adminKey();
  if (!key || typeof input !== "string" || !sameKey(input.trim(), key)) notFound();
  (await cookies()).set(ADMIN_COOKIE, newAdminToken(key, Date.now()), {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/quan-ly",
    maxAge: ADMIN_DAYS * 86_400,
  });
  redirect("/quan-ly");
}
