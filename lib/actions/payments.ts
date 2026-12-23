"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction } from "@/lib/actions/context";
import { db } from "@/lib/db/client";
import { loadTripBundle } from "@/lib/db/load-trip";
import { callRpc } from "@/lib/db/rpc";
import { getDevice } from "@/lib/device";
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
const MarkReceivedInput = z.object({
  slug: Slug,
  fromMemberId: Id,
  kind: z.enum(["pay", "refund"]),
  expectedAmountVnd: Vnd.min(1),
});
const VoidInput = z.object({ slug: Slug, paymentId: Id });
const DISPUTE_FORBIDDEN =
  'Chỉ người nhận mới báo "Chưa nhận được" cho lần người trả tự đánh dấu. Lần bạn tự ghi "Đã nhận" thì dùng Hoàn tác.';

const VOID_FORBIDDEN = "Chỉ người đã đánh dấu mới hoàn tác được.";

type Method = "sent" | "received";
type RecordInput = {
  slug: string;
  otherId: string; // sent: người nhận; received: người chuyển
  kind: "pay" | "refund";
  expectedAmountVnd: number;
};

// Ghi một lần chuyển cho dòng (from, to, kind) của tôi. Số tiền ghi = remainingVnd do server tính, không lấy từ
// client; hàm SQL kiểm lại money_version (hai lệnh song song: lệnh sau STALE / NOTHING_TO_PAY, I-27).
async function recordPayment(
  method: Method,
  data: RecordInput,
): Promise<ActionResult<{ paymentId: string }>> {
  // Bundle đã có kèo và máy ↔ tên: không gọi loadTripContext (đọc trips, member_devices thêm lần nữa).
  const [bundle, device] = await Promise.all([loadTripBundle(data.slug), getDevice()]);
  if (!bundle) return fail("TRIP_NOT_FOUND");
  if (!bundle.members.some((m) => m.id === data.otherId)) return fail("TRIP_NOT_FOUND");
  const me = device && bundle.memberDevices.find((d) => d.device_id === device.id)?.member_id;
  if (!me) return fail("NOT_MEMBER");

  const [fromId, toId] = method === "sent" ? [me, data.otherId] : [data.otherId, me];
  const findLine = (b: NonNullable<typeof bundle>) =>
    tripMoney(b).lines.find((l) => l.fromId === fromId && l.toId === toId && l.kind === data.kind);
  const line = findLine(bundle);
  if (!line || line.remainingVnd <= 0) return fail("NOTHING_TO_PAY");
  if (
    !can(method === "sent" ? "markSent" : "markReceived", {
      viewerId: me,
      creatorId: bundle.trip.creator_member_id,
      tripStatus: bundle.trip.status,
      line,
    })
  ) {
    return fail("FORBIDDEN");
  }
  if (line.remainingVnd !== data.expectedAmountVnd) {
    return fail("STALE", undefined, { current: line.remainingVnd });
  }

  const result = await callRpc<{ payment_id: string }>("app_mark_sent", {
    p_trip_id: bundle.trip.id,
    p_device_id: device.id,
    p_from_id: fromId,
    p_to_id: toId,
    p_amount_vnd: line.remainingVnd,
    p_method: method,
    p_expected_money_version: bundle.trip.money_version,
  });
  if (!result.ok) {
    if (result.code !== "STALE") return fail(result.code);
    // Có lệnh khác ghi chen giữa: tính lại để trả số mới, hoặc báo dòng đã xong.
    const fresh = await loadTripBundle(data.slug);
    const now = fresh ? findLine(fresh) : undefined;
    if (!now || now.remainingVnd <= 0) return fail("NOTHING_TO_PAY");
    return fail("STALE", undefined, { current: now.remainingVnd });
  }
  revalidatePath(`/k/${data.slug}`, "layout");
  return ok({ paymentId: result.payment_id });
}

// US-14 · người nợ trên dòng.
export async function markSent(input: unknown): Promise<ActionResult<{ paymentId: string }>> {
  return runAction("markSent", MarkSentInput, input, (data) =>
    recordPayment("sent", { ...data, otherId: data.toMemberId }),
  );
}

// US-19 [Q13] · người được nhận trên dòng (trả tiền mặt, hoặc người trả quên bấm).
export async function markReceived(input: unknown): Promise<ActionResult<{ paymentId: string }>> {
  return runAction("markReceived", MarkReceivedInput, input, (data) =>
    recordPayment("received", { ...data, otherId: data.fromMemberId }),
  );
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

// US-21 · người nhận (to_member_id) của lần chuyển method 'sent'. Đã hủy (bất kể lý do) → ok.
export async function disputePayment(input: unknown): Promise<ActionResult<null>> {
  return runAction("disputePayment", VoidInput, input, async (data) => {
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
    const allowed = can("disputePayment", {
      viewerId: ctx.memberId,
      creatorId: ctx.trip.creatorMemberId,
      tripStatus: ctx.trip.status,
      payment: {
        recordedById: payment.recorded_by_member_id as string,
        toId: payment.to_member_id as string,
        method: payment.method as "sent" | "received",
        voided: false, // kiểm quyền theo vai; lần đã hủy trả ok ngay dưới
      },
    });
    if (!allowed) return fail("FORBIDDEN", DISPUTE_FORBIDDEN);
    if (payment.voided_at) return ok(null);

    const result = await callRpc("app_dispute_payment", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_payment_id: data.paymentId,
    });
    if (!result.ok)
      return fail(result.code, result.code === "FORBIDDEN" ? DISPUTE_FORBIDDEN : undefined);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok(null);
  });
}
