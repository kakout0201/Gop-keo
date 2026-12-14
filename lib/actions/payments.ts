"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction } from "@/lib/actions/context";
import { db } from "@/lib/db/client";
import { loadTripBundle } from "@/lib/db/load-trip";
import { callRpc } from "@/lib/db/rpc";
import { can } from "@/lib/domain/permissions";
import { Id, Slug, Vnd } from "@/lib/schemas";
import { tripMoney } from "@/lib/view/money";

// Trả tiền (04-contracts §3.6, PRD R5 R6). Server tính lại kế hoạch; hàm SQL kiểm lại money_version (D10).

const MarkSentInput = z.object({
  slug: Slug,
  toMemberId: Id,
  kind: z.enum(["pay", "refund"]),
  expectedAmountVnd: Vnd.min(1),
});
const VoidInput = z.object({ slug: Slug, paymentId: Id });

const VOID_FORBIDDEN = "Chỉ người đã đánh dấu mới hoàn tác được.";

// US-14 · người nợ trên dòng. Số tiền ghi = remainingVnd do server tính, không lấy từ client.
export async function markSent(input: unknown): Promise<ActionResult<{ paymentId: string }>> {
  return runAction("markSent", MarkSentInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const bundle = await loadTripBundle(data.slug);
    if (!bundle || bundle.trip.id !== ctx.trip.id) return fail("TRIP_NOT_FOUND");
    if (!bundle.members.some((m) => m.id === data.toMemberId)) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");

    const me = ctx.memberId;
    const line = tripMoney(bundle).lines.find(
      (l) => l.fromId === me && l.toId === data.toMemberId && l.kind === data.kind,
    );
    if (!line || line.remainingVnd <= 0) return fail("NOTHING_TO_PAY");
    if (
      !can("markSent", {
        viewerId: me,
        creatorId: ctx.trip.creatorMemberId,
        tripStatus: ctx.trip.status,
        line,
      })
    ) {
      return fail("FORBIDDEN");
    }
    if (line.remainingVnd !== data.expectedAmountVnd) {
      return fail("STALE", undefined, { current: line.remainingVnd });
    }

    const result = await callRpc<{ payment_id: string }>("app_mark_sent", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_from_id: me,
      p_to_id: data.toMemberId,
      p_amount_vnd: line.remainingVnd,
      p_method: "sent",
      p_expected_money_version: bundle.trip.money_version,
    });
    if (!result.ok) {
      if (result.code !== "STALE") return fail(result.code);
      // Có lệnh khác ghi chen giữa (I-27): tính lại để trả số mới, hoặc báo dòng đã xong.
      const fresh = await loadTripBundle(data.slug);
      const now = fresh
        ? tripMoney(fresh).lines.find(
            (l) => l.fromId === me && l.toId === data.toMemberId && l.kind === data.kind,
          )
        : undefined;
      if (!now || now.remainingVnd <= 0) return fail("NOTHING_TO_PAY");
      return fail("STALE", undefined, { current: now.remainingVnd });
    }
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ paymentId: result.payment_id });
  });
}

// US-14 · người đã ghi lần chuyển. Đã hoàn tác rồi → ok.
export async function voidPayment(input: unknown): Promise<ActionResult<null>> {
  return runAction("voidPayment", VoidInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const { data: payment, error } = await db()
      .from("payments")
      .select("recorded_by_member_id, to_member_id, method, voided_at")
      .eq("trip_id", ctx.trip.id)
      .eq("id", data.paymentId)
      .maybeSingle();
    if (error) throw error;
    if (!payment) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    const recordedById = payment.recorded_by_member_id as string;
    if (recordedById !== ctx.memberId) return fail("FORBIDDEN", VOID_FORBIDDEN);
    if (payment.voided_at) return ok(null);

    const result = await callRpc("app_void_payment", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_payment_id: data.paymentId,
    });
    if (!result.ok)
      return fail(result.code, result.code === "FORBIDDEN" ? VOID_FORBIDDEN : undefined);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok(null);
  });
}
