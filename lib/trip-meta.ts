import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db/client";
import { formatDateRange } from "@/lib/domain/text";
import { Slug } from "@/lib/schemas";
import { maskMoney } from "@/lib/view/og-text";

export type TripMeta = { title: string; creatorName: string; status: string };

// Thẻ xem trước khi dán link vào Zalo (kiến trúc D2): chỉ tên kèo, người rủ và trạng thái chung. Không đọc bảng tiền,
// tài khoản hay giá chỗ ở. Không phụ thuộc người xem nên được cache vài phút.
export async function tripMeta(slug: string): Promise<TripMeta | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`trip-meta:${slug}`);
  if (!Slug.safeParse(slug).success) return null;
  const { data: trip } = await db()
    .from("trips")
    .select("id, title, creator_member_id, closed_date_option_id")
    .eq("slug", slug)
    .maybeSingle();
  if (!trip) return null;
  const [{ data: creator }, { data: date }] = await Promise.all([
    db()
      .from("members")
      .select("display_name")
      .eq("trip_id", trip.id)
      .eq("id", trip.creator_member_id)
      .maybeSingle(),
    trip.closed_date_option_id
      ? db()
          .from("date_options")
          .select("destination, start_date, end_date")
          .eq("trip_id", trip.id)
          .eq("id", trip.closed_date_option_id)
          .maybeSingle()
      : { data: null },
  ]);
  return {
    title: maskMoney(trip.title as string),
    creatorName: maskMoney((creator?.display_name as string) ?? ""),
    status: date
      ? `Đã chốt ${[
          date.destination && maskMoney(date.destination as string),
          formatDateRange(date.start_date as string, date.end_date as string),
        ]
          .filter(Boolean)
          .join(" · ")}`
      : "Đang chọn ngày đi",
  };
}
