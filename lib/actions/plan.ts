"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction } from "@/lib/actions/context";
import { callRpc, type RpcResult } from "@/lib/db/rpc";
import { MAX_PLAN_DAY, MAX_PLAN_LINES } from "@/lib/domain/plan";
import { Id, PlanNote, PlanTitle, PlanUrl, Slug } from "@/lib/schemas";

// Lịch trình (04-contracts §3.7, PRD R18) · mọi thành viên, kèo đang vote hay đã chốt.

const Version = z.number().int().min(1);
const DayNo = z.number().int().min(0).max(MAX_PLAN_DAY);
const Time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ chưa đúng")
  .nullable();

async function run(
  slug: string,
  call: (ids: { p_trip_id: string; p_device_id: string }) => Promise<RpcResult<object>>,
): Promise<ActionResult<{ ok: true }>> {
  const ctx = await loadTripContext(slug);
  if (!ctx) return fail("TRIP_NOT_FOUND");
  if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
  const result = await call({ p_trip_id: ctx.trip.id, p_device_id: ctx.deviceId });
  if (!result.ok) {
    if (result.reason === "ITEM_GONE")
      return fail("TRIP_NOT_FOUND", "Mục này vừa bị người khác xóa.");
    if (result.code === "TRIP_NOT_FOUND")
      return fail("TRIP_NOT_FOUND", "Người lo việc này vừa bị xóa khỏi kèo. Bấm lưu lần nữa nhé.");
    if (result.code === "STALE")
      return fail("STALE", "Người khác vừa sửa mục này. Bấm lần nữa nếu bạn vẫn muốn theo ý mình.");
    if (result.code === "LIMIT_REACHED")
      return fail("LIMIT_REACHED", "Lịch trình chỉ chứa được 100 mục.");
    return fail(result.code);
  }
  revalidatePath(`/k/${slug}`, "layout");
  return ok({ ok: true as const });
}

// US-30. itemId null = thêm mới; sửa thì kèm version đang thấy.
export async function savePlanItem(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({
    slug: Slug,
    itemId: Id.nullable(),
    expectedVersion: Version.nullable(),
    dayNo: DayNo,
    time: Time,
    title: PlanTitle,
    note: PlanNote,
    url: PlanUrl,
    assigneeId: Id.nullable(),
  });
  return runAction("savePlanItem", Input, input, (d) =>
    run(d.slug, (ids) =>
      callRpc("app_save_plan_item", {
        ...ids,
        p_item_id: d.itemId,
        p_expected_version: d.expectedVersion,
        p_day_no: d.dayNo,
        p_start_time: d.dayNo === 0 ? null : d.time, // việc chuẩn bị không có giờ
        p_title: d.title,
        p_note: d.note,
        p_url: d.url,
        p_assignee_id: d.assigneeId,
      }),
    ),
  );
}

export async function setPlanItemDone(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({ slug: Slug, itemId: Id, done: z.boolean() });
  return runAction("setPlanItemDone", Input, input, (d) =>
    run(d.slug, (ids) =>
      callRpc("app_set_plan_item_done", { ...ids, p_item_id: d.itemId, p_done: d.done }),
    ),
  );
}

export async function deletePlanItem(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({ slug: Slug, itemId: Id, expectedVersion: Version });
  return runAction("deletePlanItem", Input, input, (d) =>
    run(d.slug, (ids) =>
      callRpc("app_delete_plan_item", {
        ...ids,
        p_item_id: d.itemId,
        p_expected_version: d.expectedVersion,
      }),
    ),
  );
}

// US-35: nhiều việc vào một ngày, được hết hoặc không được gì.
export async function addPlanItems(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({
    slug: Slug,
    dayNo: DayNo,
    items: z
      .array(z.object({ time: Time, title: PlanTitle }))
      .min(1, "Ghi ít nhất một việc")
      .max(MAX_PLAN_LINES, `Mỗi lần thêm tối đa ${MAX_PLAN_LINES} việc`),
  });
  return runAction("addPlanItems", Input, input, (d) =>
    run(d.slug, (ids) =>
      callRpc("app_add_plan_items", {
        ...ids,
        p_day_no: d.dayNo,
        p_items: d.dayNo === 0 ? d.items.map((i) => ({ ...i, time: null })) : d.items,
      }),
    ),
  );
}

// US-34: link lịch trình tham khảo (TikTok, Facebook, bài viết). Trống = bỏ link.
export async function setPlanUrl(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({ slug: Slug, url: PlanUrl });
  return runAction("setPlanUrl", Input, input, (d) =>
    run(d.slug, (ids) => callRpc("app_set_plan_url", { ...ids, p_url: d.url })),
  );
}
