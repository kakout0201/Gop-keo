import "server-only";
import { db } from "@/lib/db/client";
import type { EventRow } from "@/lib/db/load-trip";

// Các sự kiện của một khoản chi (Lịch sử, AC-11.4), cũ trước. Luôn lọc theo kèo (join trips theo slug).
export async function loadExpenseEvents(slug: string, expenseId: string): Promise<EventRow[]> {
  const { data, error } = await db()
    .from("trip_events")
    .select("id, kind, actor_member_id, expense_id, payload, created_at, trips!inner()")
    .eq("trips.slug", slug)
    .eq("expense_id", expenseId)
    .order("id", { ascending: true })
    .returns<EventRow[]>();
  if (error) throw error;
  return data ?? [];
}
