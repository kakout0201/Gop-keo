import "server-only";
import { db } from "@/lib/db/client";
import { formatDateRange } from "@/lib/domain/text";
import { getDevice } from "@/lib/device";

type Row = {
  members: {
    trips: { slug: string; title: string; closed_date_option_id: string | null };
  };
};
export type MyTrip = { slug: string; title: string; status: string };

// DB lỗi thì ẩn danh sách, trang chủ vẫn còn nút "Tạo chuyến đi".
const failed = (code: string): MyTrip[] => {
  console.error("home: db error", code);
  return [];
};

// "Kèo của bạn" ở trang chủ (US-32): chỉ những kèo mà máy này đang gắn tên, mới vào trước. Không có cookie → rỗng.
export async function myTrips(): Promise<MyTrip[]> {
  const device = await getDevice();
  if (!device) return [];
  const { data, error } = await db()
    .from("member_devices")
    .select("members!inner(trips!members_trip_id_fkey!inner(slug, title, closed_date_option_id))")
    .eq("device_id", device.id)
    .order("created_at", { ascending: false })
    .limit(10)
    .returns<Row[]>();
  if (error) return failed(error.code);
  const trips = data.map((r) => r.members.trips);
  const closedIds = trips.flatMap((t) => t.closed_date_option_id ?? []);
  const dates = closedIds.length
    ? await db()
        .from("date_options")
        .select("id, destination, start_date, end_date")
        .in("id", closedIds)
    : { data: [], error: null };
  if (dates.error) return failed(dates.error.code);
  const labels = new Map(
    dates.data.map((d) => [
      d.id,
      [d.destination, formatDateRange(String(d.start_date), String(d.end_date))]
        .filter(Boolean)
        .join(" · "),
    ]),
  );
  return trips.map((t) => {
    const label = t.closed_date_option_id && labels.get(t.closed_date_option_id);
    return { slug: t.slug, title: t.title, status: label ? `Đã chốt ${label}` : "Đang chọn ngày" };
  });
}
