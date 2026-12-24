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
