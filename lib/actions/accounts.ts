"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction, type TripContext } from "@/lib/actions/context";
import { callRpc } from "@/lib/db/rpc";
import { findBank, isKnownBankBin } from "@/lib/domain/banks";
import { can } from "@/lib/domain/permissions";
import { formatTime, toBankName } from "@/lib/domain/text";
import { Slug } from "@/lib/schemas";

// Tài khoản nhận tiền (04-contracts §3.5, PRD R8 R12). Số TK, tên chủ TK không vào log hay trip_events.

const SaveInput = z.object({
  slug: Slug,
  bankBin: z
    .string()
    .regex(/^\d{6}$/, "Chọn ngân hàng")
    .refine(isKnownBankBin, "Chọn ngân hàng"),
  accountNumber: z
    .string()
    .transform((s) => s.replace(/[\s.-]/g, ""))
    .pipe(z.string().regex(/^\d{4,19}$/, "Số tài khoản gồm 4–19 chữ số")),
  accountName: z
    .string()
    .transform(toBankName)
    .pipe(z.string().regex(/^[A-Z][A-Z ]{0,48}[A-Z]$/, "Nhập tên chủ tài khoản (2–50 chữ cái)")),
});
const DeleteInput = z.object({ slug: Slug });

const COOLDOWN_MESSAGE = (allowedAt: string) =>
  `Máy mới cần đợi 24 giờ mới được đổi tài khoản nhận tiền. Bạn dùng máy cũ, hoặc quay lại sau ${formatTime(allowedAt)}.`;

function guardFail<T>(result: { code: string } & Record<string, unknown>): ActionResult<T> {
  if (result.code === "FORBIDDEN" && result.reason === "NEW_DEVICE_COOLDOWN") {
    const allowedAt = new Date(String(result.allowedAt)).toISOString();
    return fail("FORBIDDEN", COOLDOWN_MESSAGE(allowedAt), {
      reason: "NEW_DEVICE_COOLDOWN",
      allowedAt,
    });
  }
  return fail(result.code as Parameters<typeof fail>[0]);
}

const mayEdit = (ctx: TripContext) =>
  can("editOwnPayoutAccount", {
    viewerId: ctx.memberId,
    creatorId: ctx.trip.creatorMemberId,
    tripStatus: ctx.trip.status,
  });

// US-12 · chính mình. Thời gian chờ 24 giờ (R12a) do hàm SQL kiểm bằng now() của DB.
export async function savePayoutAccount(input: unknown): Promise<ActionResult<null>> {
  return runAction("savePayoutAccount", SaveInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    if (!mayEdit(ctx)) return fail("FORBIDDEN");

    const result = await callRpc("app_save_payout_account", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_bank_bin: data.bankBin,
      p_bank_name: findBank(data.bankBin)!.shortName,
      p_account_number: data.accountNumber,
      p_account_name: data.accountName,
    });
    if (!result.ok) return guardFail(result);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok(null);
  });
}

export async function deletePayoutAccount(input: unknown): Promise<ActionResult<null>> {
  return runAction("deletePayoutAccount", DeleteInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    if (!mayEdit(ctx)) return fail("FORBIDDEN");

    const result = await callRpc("app_delete_payout_account", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
    });
    if (!result.ok) return guardFail(result);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok(null);
  });
}
