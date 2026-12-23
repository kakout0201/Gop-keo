import "server-only";
import { db } from "@/lib/db/client";

// Tên gần nhất máy này đã dùng ở một kèo bất kỳ (slice 08): chỉ để gợi ý ô "Tên của bạn" cho chính máy đó.
// Không trả gì của người khác, không gắn máy vào tên nào. Một truy vấn: nối members qua khóa ngoại (trip_id, member_id).
export async function lastNameOnDevice(deviceId: string): Promise<string | null> {
  const { data, error } = await db()
    .from("member_devices")
    .select("members!inner(display_name)")
    .eq("device_id", deviceId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ members: { display_name: string } }>();
  if (error) throw error;
  return data?.members.display_name ?? null;
}
