"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { nameKey } from "@/lib/domain/text";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction } from "@/lib/actions/context";
import { db } from "@/lib/db/client";
import { callRpc } from "@/lib/db/rpc";
import { ensureDevice, getDevice } from "@/lib/device";
import { currentIpKey, RATE_LIMITS, toBytea } from "@/lib/rate-limit";
import { Id, MemberName, Slug } from "@/lib/schemas";

const memberName = async (tripId: string, memberId: string) => {
  const { data } = await db()
    .from("members")
    .select("display_name")
    .eq("trip_id", tripId)
    .eq("id", memberId)
    .maybeSingle();
  return (data?.display_name as string | undefined) ?? "";
};

// US-04, US-20 (04-contracts §3.2, PRD R1/Q5). Tạo cookie nếu chưa có.
export async function claimMember(
  input: unknown,
): Promise<ActionResult<{ memberId: string; newDevice: boolean }>> {
  const Input = z.object({
    slug: Slug,
    memberId: Id,
    confirmOtherDevice: z.boolean().default(false),
  });
  return runAction("claimMember", Input, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const device = await ensureDevice();
    if (!device.ok) return fail("RATE_LIMITED", undefined, { retryAfterSec: device.retryAfterSec });
    const result = await callRpc<{ member_id: string; new_device: boolean }>("app_claim_member", {
      p_trip_id: ctx.trip.id,
      p_device_id: device.deviceId,
      p_member_id: data.memberId,
      p_confirm_other_device: data.confirmOtherDevice,
    });
    if (!result.ok) {
      if (result.code === "NAME_IN_USE_ELSEWHERE") {
        const name = await memberName(ctx.trip.id, data.memberId);
        return fail(
          "NAME_IN_USE_ELSEWHERE",
          `Tên ${name} đang được dùng trên một máy khác. Đây là bạn trên máy mới?`,
          { memberId: data.memberId },
        );
      }
      if (result.code === "TRIP_NOT_FOUND")
        return fail("TRIP_NOT_FOUND", "Tên này không còn trong kèo. Bạn chọn tên khác nhé.");
      return fail(result.code);
    }
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ memberId: result.member_id, newDevice: result.new_device });
  });
}

// US-04 "Chưa thấy tên mình?". Tạo cookie nếu chưa có.
export async function joinAsNewMember(input: unknown): Promise<ActionResult<{ memberId: string }>> {
  const Input = z.object({ slug: Slug, displayName: MemberName });
  return runAction("joinAsNewMember", Input, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const device = await ensureDevice();
    if (!device.ok) return fail("RATE_LIMITED", undefined, { retryAfterSec: device.retryAfterSec });
    const result = await callRpc<{ member_id: string }>("app_join_member", {
      p_trip_id: ctx.trip.id,
      p_device_id: device.deviceId,
      p_display_name: data.displayName,
      p_name_key: nameKey(data.displayName),
      p_ip_key_hash: toBytea(await currentIpKey("join_member:ip")),
      p_ip_windows: RATE_LIMITS["join_member:ip"],
    });
    if (!result.ok) {
      if (result.code === "NAME_TAKEN") {
        const memberId = String(result.member_id);
        const name = await memberName(ctx.trip.id, memberId);
        return fail("NAME_TAKEN", `Đã có "${name}" trong kèo. Bạn là ${name} này à?`, { memberId });
      }
      if (result.code === "LIMIT_REACHED") return fail("LIMIT_REACHED", "Kèo đã đủ 20 người.");
      return fail(result.code);
    }
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ memberId: result.member_id });
  });
}

// US-31 "sửa tên": chỉ đổi tên của chính mình; phiếu, khoản chi gắn theo id nên giữ nguyên.
export async function renameMember(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({ slug: Slug, displayName: MemberName });
  return runAction("renameMember", Input, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    const result = await callRpc("app_rename_member", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_display_name: data.displayName,
      p_name_key: nameKey(data.displayName),
    });
    if (!result.ok) {
      if (result.code === "NAME_TAKEN")
        return fail("NAME_TAKEN", "Trong kèo đã có người tên này, bạn chọn tên khác nhé.");
      if (result.code === "FORBIDDEN")
        return fail("FORBIDDEN", "Chỉ sửa được tên ở máy đã tạo tên này.");
      return fail(result.code);
    }
    revalidatePath(`/k/${data.slug}`, "layout");
    updateTag(`trip-meta:${data.slug}`); // tên người rủ trên thẻ xem trước link
    return ok({ ok: true as const });
  });
}

// US-37: xóa tên bấm nhầm hoặc người không đi nữa. Người tạo kèo, hoặc máy đã tạo ra tên đó; dính tiền thì không xóa.
export async function removeMember(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({ slug: Slug, memberId: Id });
  return runAction("removeMember", Input, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    const result = await callRpc("app_remove_member", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_member_id: data.memberId,
    });
    if (!result.ok) {
      if (result.code === "TRIP_NOT_FOUND")
        return fail("TRIP_NOT_FOUND", "Tên này không còn trong kèo.");
      const message = REMOVE_BLOCKED[String(result.reason)]?.(String(result.name));
      return message ? fail("FORBIDDEN", message) : fail(result.code);
    }
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ ok: true as const });
  });
}

// Lý do app_remove_member không cho xóa → câu báo.
const REMOVE_BLOCKED: Record<string, (name: string) => string> = {
  CREATOR: () => "Không xóa được tên người tạo kèo.",
  NEW_DEVICE: () => "Máy mới cần đợi 24 giờ mới xóa được tên người khác. Bạn dùng máy cũ nhé.",
  IN_EXPENSE: (name) => `Cần bỏ ${name} khỏi các khoản chi trước khi xóa khỏi kèo.`,
  PAYMENT: (name) => `${name} đã có giao dịch chuyển tiền nên không xóa được.`,
  WROTE_EXPENSE: (name) =>
    `${name} đã ghi, sửa hoặc trả một khoản chi nên không xóa được, để giữ đúng lịch sử tiền.`,
  HAS_ACCOUNT: (name) =>
    `${name} đã nhập tài khoản nhận tiền. ${name} cần xóa tài khoản trước, rồi mới xóa tên được.`,
};

// "· đổi": bỏ gắn tên trên máy này (không tạo cookie).
export async function releaseClaim(input: unknown): Promise<ActionResult<{ released: true }>> {
  return runAction("releaseClaim", z.object({ slug: Slug }), input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const device = await getDevice();
    if (!device || !ctx.memberId) return fail("NOT_MEMBER");
    const result = await callRpc("app_release_claim", {
      p_trip_id: ctx.trip.id,
      p_device_id: device.id,
    });
    if (!result.ok) return fail(result.code);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ released: true });
  });
}
