import "server-only";
import { db } from "@/lib/db/client";
import type { EventRow } from "@/lib/db/load-trip";

// Các sự kiện của một khoản chi (Lịch sử, AC-11.4), cũ trước. Luôn lọc theo trip_id.
export async function loadExpenseEvents(tripId: string, expenseId: string): Promise<EventRow[]> {
  const { data, error } = await db()
    .from("trip_events")
    .select("id, kind, actor_member_id, expense_id, payload, created_at")
    .eq("trip_id", tripId)
    .eq("expense_id", expenseId)
    .order("id", { ascending: true })
    .returns<EventRow[]>();
  if (error) throw error;
  return data ?? [];
}

// Id kèo theo slug (trang S7 sửa cần để lọc sự kiện theo kèo).
export async function tripIdBySlug(slug: string): Promise<string | null> {
  const { data, error } = await db().from("trips").select("id").eq("slug", slug).maybeSingle();
  if (error) throw error;
  return (data?.id as string | undefined) ?? null;
}
