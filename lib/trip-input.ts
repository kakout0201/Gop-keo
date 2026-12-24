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
import { nameKey } from "@/lib/domain/text";
import { countDays, MAX_PLACES, MAX_PLACES_EACH, MAX_TRIP_DAYS } from "@/lib/domain/trip-options";

// Ngày hôm nay theo giờ Việt Nam (UTC+7), dạng YYYY-MM-DD.
export function todayVn(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

const DateRange = z
  .object({
    id: Id.optional(), // sửa kèo: lựa chọn cũ, giữ phiếu kể cả khi đổi tên nơi đi
    destination: Destination.nullable().default(null), // null = kèo chỉ chọn ngày
    start: IsoDate,
    end: IsoDate,
  })
  .refine((r) => countDays(r) >= 1, "Ngày kết thúc phải sau ngày bắt đầu")
  .refine((r) => countDays(r) <= MAX_TRIP_DAYS, "Mỗi lựa chọn dài tối đa 14 ngày");

const PlaceInput = z.object({
  name: PlaceName,
  destination: Destination.nullable().default(null), // nơi đi của chỗ ở; null = kèo một nơi
  pricePerNightVnd: Vnd.min(1000, "Giá chỗ ở tối thiểu 1.000 ₫")
    .max(1_000_000_000, "Giá chỗ ở tối đa 1 tỷ đồng")
    .nullable(),
  url: z
    .url("Link chỗ ở chưa đúng, cần bắt đầu bằng https://")
    .startsWith("https://", "Link chỗ ở cần bắt đầu bằng https://")
    .max(500, "Link chỗ ở tối đa 500 ký tự")
    .nullable(),
});

// 04-contracts §3.1 createTrip (PRD R2: tối đa 10 lựa chọn ngày, không chọn ngày đã qua, không chồng nhau; 0–6 chỗ mỗi nơi).
export const CreateTripInput = z
  .object({
    title: TripTitle,
    creatorName: MemberName,
    dateRanges: z.array(DateRange).min(1, "Chọn ít nhất 1 ngày").max(10, "Tối đa 10 lựa chọn ngày"),
    places: z.array(PlaceInput).max(MAX_PLACES, `Tối đa ${MAX_PLACES} chỗ ở`),
    closed: z.boolean().default(false), // US-36: nhóm đã hẹn xong, tạo ra là kèo đã chốt
    members: z.array(MemberName).max(19, "Nhóm tối đa 20 người").default([]), // R13: tên chép từ nhóm cũ
  })
  .superRefine((data, ctx) => {
    checkOverlap(data.dateRanges, ctx, todayVn());
    checkPlaces(data, ctx);
    if (data.closed && (data.dateRanges.length > 1 || data.dateRanges[0]?.destination)) {
      const message = "Đã chốt ngày rồi thì chỉ giữ một lựa chọn ngày";
      ctx.addIssue({ code: "custom", path: ["dateRanges"], message });
    }
    if (data.closed && data.places.length > 1) {
      const message = "Đã chốt ngày rồi thì chỉ ghi một chỗ ở";
      ctx.addIssue({ code: "custom", path: ["places"], message });
    }
    const seen = new Set([nameKey(data.creatorName)]);
    for (const name of data.members) {
      const key = nameKey(name);
      if (seen.has(key)) {
        const message = `Nhóm đã có ${name}. Bạn sửa tên mình hoặc bỏ chọn ${name} nhé`;
        ctx.addIssue({ code: "custom", path: ["creatorName"], message });
      }
      seen.add(key);
    }
  });

// Kèo nhiều nơi: chỗ ở phải thuộc một nơi đang có. Kèo một nơi: chỗ ở không ghi nơi đi.
function checkPlaces(
  data: { dateRanges: { destination: string | null }[]; places: { destination: string | null }[] },
  ctx: z.RefinementCtx,
): void {
  const where = new Set(data.dateRanges.map((r) => r.destination));
  const add = (message: string) => ctx.addIssue({ code: "custom", path: ["places"], message });
  if (data.places.some((p) => !where.has(p.destination))) add("Có chỗ ở chưa rõ thuộc nơi đi nào");
  for (const d of where) {
    if (data.places.filter((p) => p.destination === d).length > MAX_PLACES_EACH)
      add(d ? `${d}: tối đa ${MAX_PLACES_EACH} chỗ ở` : `Tối đa ${MAX_PLACES_EACH} chỗ ở`);
  }
}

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
    places: z
      .array(PlaceInput.extend({ id: Id.optional() }))
      .max(MAX_PLACES, `Tối đa ${MAX_PLACES} chỗ ở`),
  })
  .superRefine((data, ctx) => {
    checkOverlap(data.dateRanges, ctx, null);
    checkPlaces(data, ctx);
  });
