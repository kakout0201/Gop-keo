"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { nameKey } from "@/lib/domain/text";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction, type TripContext } from "@/lib/actions/context";
import { callRpc } from "@/lib/db/rpc";
import { ensureDevice } from "@/lib/device";
import { currentIpKey, RATE_LIMITS, toBytea } from "@/lib/rate-limit";
import { randomSlug } from "@/lib/slug";
import { Id, PhotoAlbumUrl, PinnedNote, Slug } from "@/lib/schemas";
import { CreateTripInput, UpdateTripInput } from "@/lib/trip-input";

// US-01 (04-contracts §3.1). Tạo cookie nếu chưa có.
export async function createTrip(input: unknown): Promise<ActionResult<{ slug: string }>> {
  return runAction("createTrip", CreateTripInput, input, async (data) => {
    const device = await ensureDevice();
    if (!device.ok) return fail("RATE_LIMITED", undefined, { retryAfterSec: device.retryAfterSec });

    const slug = randomSlug();
    const result = await callRpc<{ trip_id: string }>("app_create_trip", {
      p_slug: slug,
      p_title: data.title,
      p_creator_name: data.creatorName,
      p_name_key: nameKey(data.creatorName),
      p_date_ranges: data.dateRanges,
      p_places: data.places,
      p_device_id: device.deviceId,
      p_ip_key_hash: toBytea(await currentIpKey("create_trip:ip")),
      p_ip_windows: RATE_LIMITS["create_trip:ip"],
      p_closed: data.closed,
      p_members: data.members.map((name) => ({ name, key: nameKey(name) })),
    });
    if (!result.ok) {
      if (result.code === "LIMIT_REACHED") {
        return fail("LIMIT_REACHED", "Bạn đã tạo 20 kèo trong 24 giờ qua. Mai tạo tiếp nhé.");
      }
      return fail(result.code);
    }
    return ok({ slug });
  });
}

// Sửa / chốt / mở lại: chỉ người tạo (PRD R9). Thứ tự lỗi theo ma trận quyền 05-test-plan §3b:
// chưa chọn tên → NOT_MEMBER; không phải người tạo → FORBIDDEN; người tạo mà kèo sai trạng thái → TRIP_CLOSED.
// Hàm SQL kiểm lại cả ba điều kiện trong khóa theo kèo.
type CreatorCtx = TripContext & { deviceId: string; memberId: string };
function creatorGate(
  ctx: TripContext | null,
  needVoting: boolean,
): ActionResult<never> | CreatorCtx {
  if (!ctx) return fail("TRIP_NOT_FOUND");
  if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
  if (ctx.memberId !== ctx.trip.creatorMemberId) {
    return fail("FORBIDDEN", "Chỉ người tạo kèo mới làm được việc này.");
  }
  if (needVoting && ctx.trip.status !== "voting") return fail("TRIP_CLOSED");
  return ctx as CreatorCtx;
}
const isFail = (v: ActionResult<never> | CreatorCtx): v is ActionResult<never> => "ok" in v;

// Lý do VALIDATION do app_update_trip trả về (kiểm lại trong SQL) → câu hiện cho người dùng.
const UPDATE_REASONS: Record<string, { field: "dateRanges" | "places"; message: string }> = {
  PAST_DATE: { field: "dateRanges", message: "Không thêm được ngày đã qua" },
  OVERLAP: { field: "dateRanges", message: "Các khoảng ngày bị chồng nhau" },
  DUP_PLACE: { field: "places", message: "Một chỗ ở bị lặp lại, bạn tải lại trang rồi sửa nhé" },
  COUNT: { field: "dateRanges", message: "Tối đa 10 lựa chọn ngày và 10 chỗ ở" },
  PLACE_DESTINATION: { field: "places", message: "Có chỗ ở chưa rõ thuộc nơi đi nào" },
};

// US-08 (04-contracts §3.1 updateTrip). Lựa chọn bị bỏ thì xóa cùng phiếu.
export async function updateTrip(input: unknown): Promise<ActionResult<{ ok: true }>> {
  return runAction("updateTrip", UpdateTripInput, input, async (data) => {
    const ctx = creatorGate(await loadTripContext(data.slug), true);
    if (isFail(ctx)) return ctx;
    const result = await callRpc("app_update_trip", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_title: data.title,
      p_date_ranges: data.dateRanges,
      p_places: data.places.map((p) => ({ ...p, id: p.id ?? null })),
    });
    if (!result.ok) {
      if (result.code === "VALIDATION") {
        const reason = UPDATE_REASONS[String(result.reason)] ?? UPDATE_REASONS.COUNT;
        return fail("VALIDATION", reason.message, {
          fieldErrors: { [reason.field]: [reason.message] },
        });
      }
      return fail(result.code);
    }
    revalidatePath(`/k/${data.slug}`, "layout");
    updateTag(`trip-meta:${data.slug}`); // ảnh và thẻ xem trước link
    return ok({ ok: true as const });
  });
}

// US-06 (04-contracts §3.1 closeTrip). Chỗ bắt buộc nếu kèo có chỗ (hàm SQL kiểm → VALIDATION).
export async function closeTrip(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({ slug: Slug, dateOptionId: Id, placeOptionId: Id.nullable() });
  return runAction("closeTrip", Input, input, async (data) => {
    const ctx = creatorGate(await loadTripContext(data.slug), true);
    if (isFail(ctx)) return ctx;
    const result = await callRpc("app_close_trip", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_date_option_id: data.dateOptionId,
      p_place_option_id: data.placeOptionId,
    });
    if (!result.ok) {
      if (result.code === "VALIDATION") {
        return fail(
          "VALIDATION",
          result.reason === "PLACE_DESTINATION"
            ? "Chỗ ở này không thuộc nơi bạn đang chốt. Bạn chọn lại nhé."
            : "Chọn một chỗ ở để chốt nhé.",
        );
      }
      return fail(result.code);
    }
    revalidatePath(`/k/${data.slug}`, "layout");
    updateTag(`trip-meta:${data.slug}`); // ảnh và thẻ xem trước link
    return ok({ ok: true as const });
  });
}

// US-07 [Q7] (04-contracts §3.1 reopenVoting). Phiếu cũ giữ nguyên; kèo đang vote → ok, không đổi gì.
export async function reopenVoting(input: unknown): Promise<ActionResult<{ ok: true }>> {
  return runAction("reopenVoting", z.object({ slug: Slug }), input, async (data) => {
    const ctx = creatorGate(await loadTripContext(data.slug), false);
    if (isFail(ctx)) return ctx;
    const result = await callRpc("app_reopen_voting", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
    });
    if (!result.ok) return fail(result.code);
    revalidatePath(`/k/${data.slug}`, "layout");
    updateTag(`trip-meta:${data.slug}`); // ảnh và thẻ xem trước link
    return ok({ ok: true as const });
  });
}

// US-29 (04-contracts §3.1 updateTripPin) · mọi thành viên. Chỉ gửi ô đã sửa: ô không gửi giữ giá trị hiện tại, để người
// dán link ảnh không ghi đè ghi chú người khác vừa sửa.
export async function updateTripPin(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const Input = z.object({
    slug: Slug,
    pinnedNote: PinnedNote.optional(),
    photoAlbumUrl: PhotoAlbumUrl.optional(),
  });
  return runAction("updateTripPin", Input, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    const result = await callRpc("app_update_trip_pin", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_pinned_note: data.pinnedNote ?? null,
      p_photo_album_url: data.photoAlbumUrl ?? null,
      p_set_note: data.pinnedNote !== undefined,
      p_set_album: data.photoAlbumUrl !== undefined,
    });
    if (!result.ok) return fail(result.code);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ ok: true as const });
  });
}
