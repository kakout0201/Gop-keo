import { z } from "zod";
import { Id, IsoDate, MemberName, PlaceName, Slug, TripTitle, Vnd } from "@/lib/schemas";

// Ngày hôm nay theo giờ Việt Nam (UTC+7), dạng YYYY-MM-DD.
export function todayVn(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

const DAY_MS = 86_400_000;
const days = (start: string, end: string) =>
  Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS);

export const DateRange = z
  .object({ start: IsoDate, end: IsoDate })
  .refine((r) => days(r.start, r.end) >= 0, "Ngày kết thúc phải sau ngày bắt đầu")
  .refine((r) => days(r.start, r.end) <= 13, "Mỗi lựa chọn dài tối đa 14 ngày");

export const PlaceInput = z.object({
  name: PlaceName,
  pricePerNightVnd: Vnd.min(1000, "Giá chỗ ở tối thiểu 1.000 ₫")
    .max(1_000_000_000, "Giá chỗ ở tối đa 1 tỷ đồng")
    .nullable(),
  url: z
    .url("Link chỗ ở chưa đúng, cần bắt đầu bằng https://")
    .startsWith("https://", "Link chỗ ở cần bắt đầu bằng https://")
    .max(500, "Link chỗ ở tối đa 500 ký tự")
    .nullable(),
});

// 04-contracts §3.1 createTrip (PRD R2: tối đa 10 lựa chọn ngày, không chọn ngày đã qua, không chồng nhau; 0–6 chỗ).
export const CreateTripInput = z
  .object({
    title: TripTitle,
    creatorName: MemberName,
    dateRanges: z.array(DateRange).min(1, "Chọn ít nhất 1 ngày").max(10, "Tối đa 10 lựa chọn ngày"),
    places: z.array(PlaceInput).max(6, "Tối đa 6 chỗ"),
  })
  .superRefine((data, ctx) => checkOverlap(data.dateRanges, ctx, todayVn()));

export type CreateTripInputType = z.input<typeof CreateTripInput>;

// Các khoảng ngày không chồng nhau (dùng chung cho tạo và sửa kèo).
function checkOverlap(
  ranges: { start: string; end: string }[],
  ctx: z.RefinementCtx,
  today: string | null,
): void {
  const sorted = [...ranges].sort((a, b) => a.start.localeCompare(b.start));
  sorted.forEach((range, i) => {
    if (today !== null && range.start < today) {
      ctx.addIssue({
        code: "custom",
        path: ["dateRanges"],
        message: "Không chọn được ngày đã qua",
      });
    }
    if (i > 0 && range.start <= sorted[i - 1].end) {
      ctx.addIssue({
        code: "custom",
        path: ["dateRanges"],
        message: "Các khoảng ngày bị chồng nhau",
      });
    }
  });
}

// 04-contracts §3.1 updateTrip (US-08). Chỗ có id = sửa chỗ cũ. Ngày đã qua chỉ bị từ chối với lựa chọn MỚI
// (lựa chọn cũ của kèo có thể đã qua) — hàm SQL app_update_trip kiểm, vì cần biết lựa chọn nào đã có.
export const UpdateTripInput = z
  .object({
    slug: Slug,
    title: TripTitle,
    dateRanges: z.array(DateRange).min(1, "Chọn ít nhất 1 ngày").max(10, "Tối đa 10 lựa chọn ngày"),
    places: z.array(PlaceInput.extend({ id: Id.optional() })).max(6, "Tối đa 6 chỗ"),
  })
  .superRefine((data, ctx) => checkOverlap(data.dateRanges, ctx, null));
