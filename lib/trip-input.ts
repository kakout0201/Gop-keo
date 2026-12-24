import { z } from "zod";
import {
  Destination,
  Id,
  IsoDate,
  MemberName,
  PlaceName,
  Slug,
  TripTitle,
  Vnd,
} from "@/lib/schemas";

// Ngày hôm nay theo giờ Việt Nam (UTC+7), dạng YYYY-MM-DD.
export function todayVn(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

const DAY_MS = 86_400_000;
const days = (start: string, end: string) =>
  Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS);

const DateRange = z
  .object({
    id: Id.optional(), // sửa kèo: lựa chọn cũ, giữ phiếu kể cả khi đổi tên nơi đi
    destination: Destination.nullable().default(null), // null = kèo chỉ chọn ngày
    start: IsoDate,
    end: IsoDate,
  })
  .refine((r) => days(r.start, r.end) >= 0, "Ngày kết thúc phải sau ngày bắt đầu")
  .refine((r) => days(r.start, r.end) <= 13, "Mỗi lựa chọn dài tối đa 14 ngày");

const PlaceInput = z.object({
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
    places: z.array(PlaceInput).max(6, "Tối đa 6 chỗ ở"),
  })
  .superRefine((data, ctx) => checkOverlap(data.dateRanges, ctx, todayVn()));

// Các khoảng ngày của cùng một nơi không chồng nhau; hai nơi thì trùng ngày được (dùng chung cho tạo và sửa kèo).
function checkOverlap(
  ranges: { destination: string | null; start: string; end: string }[],
  ctx: z.RefinementCtx,
  today: string | null,
): void {
  const named = ranges.filter((r) => r.destination !== null).length;
  if (named > 0 && named < ranges.length) {
    ctx.addIssue({ code: "custom", path: ["dateRanges"], message: "Ghi tên cho từng nơi đi nhé" });
  }
  const key = (r: { destination: string | null }) => (r.destination ?? "").toLocaleLowerCase("vi");
  const sorted = [...ranges].sort(
    (a, b) => key(a).localeCompare(key(b)) || a.start.localeCompare(b.start),
  );
  sorted.forEach((range, i) => {
    if (today !== null && range.start < today) {
      ctx.addIssue({
        code: "custom",
        path: ["dateRanges"],
        message: "Không chọn được ngày đã qua",
      });
    }
    const prev = sorted[i - 1];
    if (prev && key(prev) === key(range) && range.start <= prev.end) {
      ctx.addIssue({
        code: "custom",
        path: ["dateRanges"],
        message: range.destination
          ? `${range.destination} bị ghi hai lần với ngày trùng nhau`
          : "Các khoảng ngày bị chồng nhau",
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
    places: z.array(PlaceInput.extend({ id: Id.optional() })).max(6, "Tối đa 6 chỗ ở"),
  })
  .superRefine((data, ctx) => checkOverlap(data.dateRanges, ctx, null));
