import "server-only";
import { db } from "@/lib/db/client";

// Tên gần nhất máy này đã dùng ở một kèo bất kỳ (slice 08): chỉ để gợi ý ô "Tên của bạn" cho chính máy đó.
// Không trả gì của người khác, không gắn máy vào tên nào.
export async function lastNameOnDevice(deviceId: string): Promise<string | null> {
  const { data: link, error } = await db()
    .from("member_devices")
    .select("trip_id, member_id")
    .eq("device_id", deviceId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!link) return null;
  const { data: member, error: e2 } = await db()
    .from("members")
    .select("display_name")
    .eq("trip_id", link.trip_id as string)
    .eq("id", link.member_id as string)
    .maybeSingle();
  if (e2) throw e2;
  return (member?.display_name as string | undefined) ?? null;
}
