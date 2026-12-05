import { z } from "zod";
import { IsoDate, MemberName, PlaceName, TripTitle, Vnd } from "@/lib/schemas";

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
  pricePerNightVnd: Vnd.min(0).max(1_000_000_000).nullable(),
  url: z.url().startsWith("https://").max(500).nullable(),
});

// 04-contracts §3.1 createTrip (PRD R2: tối đa 10 lựa chọn ngày, không chọn ngày đã qua, không chồng nhau; 0–6 chỗ).
export const CreateTripInput = z
  .object({
    title: TripTitle,
    creatorName: MemberName,
    dateRanges: z.array(DateRange).min(1, "Chọn ít nhất 1 ngày").max(10),
    places: z.array(PlaceInput).max(6),
  })
  .superRefine((data, ctx) => {
    const today = todayVn();
    const sorted = [...data.dateRanges].sort((a, b) => a.start.localeCompare(b.start));
    sorted.forEach((range, i) => {
      if (range.start < today) {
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
  });

export type CreateTripInputType = z.input<typeof CreateTripInput>;
