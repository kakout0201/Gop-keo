"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadTripContext, runAction, type TripContext } from "@/lib/actions/context";
import { db } from "@/lib/db/client";
import { callRpc } from "@/lib/db/rpc";
import { CATEGORIES } from "@/lib/domain/categories";
import { can } from "@/lib/domain/permissions";
import { splitWithFixed } from "@/lib/domain/split";
import { ExpenseTitle, Id, Slug, Vnd } from "@/lib/schemas";

// Chi tiêu (04-contracts §3.4, PRD R3 R3a R9 R10). Phần chia tính ở server bằng splitWithFixed, cùng hàm S7 dùng
// để xem trước.

const ExpenseFields = {
  slug: Slug,
  title: ExpenseTitle,
  amountVnd: Vnd.min(1_000, "Số tiền tối thiểu 1.000 ₫").max(
    500_000_000,
    "Số tiền tối đa 500.000.000 ₫",
  ),
  payerId: Id,
  splitMemberIds: z
    .array(Id)
    .min(1, "Chọn ít nhất 1 người để chia")
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length, "Danh sách chia bị trùng"),
  // R3a: số riêng của vài người trong danh sách chia; không gửi = chia đều.
  fixedShares: z
    .array(
      z.object({ memberId: Id, amountVnd: Vnd.min(1, "Số tiền phải lớn hơn 0").max(500_000_000) }),
    )
    .max(20)
    .default([]),
  category: z.enum(CATEGORIES).nullable().default(null), // R16: không bắt buộc
};
// Số riêng chỉ cho người được chia, mỗi người một số.
const fixedInSplit = (d: { splitMemberIds: string[]; fixedShares: { memberId: string }[] }) => {
  const chosen = new Set(d.splitMemberIds);
  const ids = d.fixedShares.map((f) => f.memberId);
  return new Set(ids).size === ids.length && ids.every((id) => chosen.has(id));
};
const fixedError = { message: "Chỉ nhập phần riêng cho người được chia", path: ["fixedShares"] };
const ExpenseInput = z.object(ExpenseFields).refine(fixedInSplit, fixedError);
const UpdateInput = z
  .object({
    ...ExpenseFields,
    expenseId: Id,
    expectedVersion: z.number().int().min(1),
  })
  .refine(fixedInSplit, fixedError);
const DeleteInput = z.object({
  slug: Slug,
  expenseId: Id,
  expectedVersion: z.number().int().min(1),
});
const SeenInput = z.object({ slug: Slug, upToEventId: z.number().int().min(0) });

const FORBIDDEN_MESSAGE = "Chỉ người ghi, người trả hoặc người tạo kèo mới làm được việc này.";
const LIMIT_MESSAGE = "Kèo đã đủ 200 khoản chi.";

type MemberLite = { id: string; name: string; joinOrder: number };

async function loadMembers(tripId: string): Promise<MemberLite[]> {
  const { data, error } = await db()
    .from("members")
    .select("id, display_name, join_order")
    .eq("trip_id", tripId)
    .order("join_order", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((m) => ({
    id: m.id as string,
    name: m.display_name as string,
    joinOrder: m.join_order as number,
  }));
}

async function loadExpense(tripId: string, expenseId: string) {
  const { data, error } = await db()
    .from("expenses")
    .select("id, created_by_member_id, payer_member_id")
    .eq("trip_id", tripId)
    .eq("id", expenseId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { createdById: data.created_by_member_id as string, payerId: data.payer_member_id as string }
    : null;
}

const MEMBER_GONE = "Có tên không còn trong kèo. Kiểm tra lại phần chia rồi bấm lưu lần nữa.";
// expenseGone: form sửa biết để về danh sách, khác với trường hợp mất tên trong phần chia.
const expenseGone = () =>
  fail("TRIP_NOT_FOUND", "Khoản chi này vừa được xóa.", { expenseGone: true });

// Phần chia theo thứ tự vào kèo; null nếu có id không thuộc kèo (→ TRIP_NOT_FOUND, không tiết lộ kèo khác);
// { error } nếu số riêng không khớp số tiền (R3a).
function sharesFor(
  members: MemberLite[],
  input: {
    amountVnd: number;
    payerId: string;
    splitMemberIds: string[];
    fixedShares: { memberId: string; amountVnd: number }[];
  },
) {
  const byId = new Map(members.map((m) => [m.id, m]));
  if (!byId.has(input.payerId)) return null;
  if (input.splitMemberIds.some((id) => !byId.has(id))) return null;
  const chosen = new Set(input.splitMemberIds);
  const split = members.filter((m) => chosen.has(m.id));
  const fixed = new Map(input.fixedShares.map((f) => [f.memberId, f.amountVnd]));
  const result = splitWithFixed(input.amountVnd, split, input.payerId, fixed);
  return "error" in result ? result : result.shares;
}

const splitFail = <T>(error: string): ActionResult<T> =>
  fail("VALIDATION", error, { fieldErrors: { fixedShares: [error] } });

function rpcFail<T>(result: { code: string } & Record<string, unknown>): ActionResult<T> {
  switch (result.code) {
    case "FORBIDDEN":
      return fail("FORBIDDEN", FORBIDDEN_MESSAGE);
    case "LIMIT_REACHED":
      return fail("LIMIT_REACHED", LIMIT_MESSAGE);
    case "STALE":
      return fail("STALE", undefined, { current: result.current });
    default:
      return fail(result.code as Parameters<typeof fail>[0]);
  }
}

const permissionCtx = (ctx: TripContext) => ({
  viewerId: ctx.memberId,
  creatorId: ctx.trip.creatorMemberId,
  tripStatus: ctx.trip.status,
});

// US-09 · thành viên.
export async function createExpense(input: unknown): Promise<ActionResult<{ expenseId: string }>> {
  return runAction("createExpense", ExpenseInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const shares = sharesFor(await loadMembers(ctx.trip.id), data);
    if (!shares) return fail("TRIP_NOT_FOUND", MEMBER_GONE);
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    if (!can("createExpense", permissionCtx(ctx))) return fail("FORBIDDEN");

    if ("error" in shares) return splitFail(shares.error); // sau kiểm quyền: 04-contracts §1

    const result = await callRpc<{ expense_id: string }>("app_create_expense", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_title: data.title,
      p_amount_vnd: data.amountVnd,
      p_payer_id: data.payerId,
      p_shares: shares,
      p_category: data.category,
    });
    if (!result.ok) return rpcFail(result);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ expenseId: result.expense_id });
  });
}

// US-11 · người ghi / người trả / người tạo kèo [Q3]. Version khác → STALE kèm khoản hiện tại.
export async function updateExpense(
  input: unknown,
): Promise<ActionResult<{ expenseId: string; version: number }>> {
  return runAction("updateExpense", UpdateInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const expense = await loadExpense(ctx.trip.id, data.expenseId);
    if (!expense) return expenseGone();
    const shares = sharesFor(await loadMembers(ctx.trip.id), data);
    if (!shares) return fail("TRIP_NOT_FOUND", MEMBER_GONE);
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    if (!can("editExpense", { ...permissionCtx(ctx), expense })) {
      return fail("FORBIDDEN", FORBIDDEN_MESSAGE);
    }

    if ("error" in shares) return splitFail(shares.error); // sau kiểm quyền: 04-contracts §1

    const result = await callRpc<{ expense_id: string; version: number }>("app_update_expense", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_expense_id: data.expenseId,
      p_expected_version: data.expectedVersion,
      p_title: data.title,
      p_amount_vnd: data.amountVnd,
      p_payer_id: data.payerId,
      p_shares: shares,
      p_category: data.category,
    });
    // Hàm SQL trả cùng một mã khi khoản chi vừa bị xóa và khi một người trong phần chia vừa bị xóa tên.
    if (!result.ok && result.code === "TRIP_NOT_FOUND")
      return (await loadExpense(ctx.trip.id, data.expenseId))
        ? fail("TRIP_NOT_FOUND", MEMBER_GONE)
        : expenseGone();
    if (!result.ok) return rpcFail(result);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ expenseId: result.expense_id, version: result.version });
  });
}

// US-11 · như sửa. Xóa mềm: khoản còn trong hoạt động.
export async function deleteExpense(input: unknown): Promise<ActionResult<{ ok: true }>> {
  return runAction("deleteExpense", DeleteInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    const expense = await loadExpense(ctx.trip.id, data.expenseId);
    if (!expense) return expenseGone();
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");
    if (!can("editExpense", { ...permissionCtx(ctx), expense })) {
      return fail("FORBIDDEN", FORBIDDEN_MESSAGE);
    }

    const result = await callRpc<Record<string, never>>("app_delete_expense", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_expense_id: data.expenseId,
      p_expected_version: data.expectedVersion,
    });
    if (!result.ok && result.code === "TRIP_NOT_FOUND") return expenseGone();
    if (!result.ok) return rpcFail(result);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ ok: true as const });
  });
}

// Nút "Đã hiểu" (P11) · thành viên. Mốc theo thành viên nên banner mất trên mọi máy của người đó.
export async function markChangesSeen(input: unknown): Promise<ActionResult<{ ok: true }>> {
  return runAction("markChangesSeen", SeenInput, input, async (data) => {
    const ctx = await loadTripContext(data.slug);
    if (!ctx) return fail("TRIP_NOT_FOUND");
    if (!ctx.deviceId || !ctx.memberId) return fail("NOT_MEMBER");

    const result = await callRpc<Record<string, never>>("app_mark_changes_seen", {
      p_trip_id: ctx.trip.id,
      p_device_id: ctx.deviceId,
      p_up_to_event_id: data.upToEventId,
    });
    if (!result.ok) return rpcFail(result);
    revalidatePath(`/k/${data.slug}`, "layout");
    return ok({ ok: true as const });
  });
}
