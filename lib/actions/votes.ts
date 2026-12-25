"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction } from "@/lib/actions/context";
import { callRpc } from "@/lib/db/rpc";
import { Id, Slug } from "@/lib/schemas";

// US-04 (04-contracts §3.3). Không tạo cookie: chưa chọn tên → NOT_MEMBER, client mở "Bạn là ai?".
export async function setVote(
  input: unknown,
): Promise<ActionResult<{ votedCount: number; memberCount: number }>> {
  const Input = z.object({
    slug: Slug,
    kind: z.enum(["date", "place"]),
    optionId: Id,
    on: z.boolean(),
  });
  return runAction("setVote", Input, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    const result = await callRpc<{ voted_count: number; member_count: number }>("app_set_vote", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_kind: data.kind,
      p_option_id: data.optionId,
      p_on: data.on,
    });
    if (!result.ok && result.code === "TRIP_NOT_FOUND")
      return fail("TRIP_NOT_FOUND", "Lựa chọn này vừa được đổi. Đã tải lại bảng mới."); // kèo còn, lựa chọn bị bỏ ở /sua
    if (!result.ok) return fail(result.code);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ votedCount: result.voted_count, memberCount: result.member_count });
  });
}
