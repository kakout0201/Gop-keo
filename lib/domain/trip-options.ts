// Chọn ngày, nơi đi, chỗ ở ở S1 (PRD R2). Thuần, dùng ở cả client lẫn server.
export const MAX_PLACES = 10; // chỗ ở của cả kèo
export const MAX_PLACES_EACH = 6; // của một nơi đi
export const MAX_TRIP_DAYS = 14;

export type DateRange = { start: string; end: string };
type Picked = { ranges: DateRange[]; anchor: string | null; tooLong?: boolean };

export const countDays = (r: DateRange) =>
  Math.round((Date.parse(`${r.end}T00:00:00Z`) - Date.parse(`${r.start}T00:00:00Z`)) / 86_400_000) +
  1;

// Chạm một ngày trên lịch.
// "trip": chạm ngày đi rồi ngày về; "day": mỗi ngày là một lựa chọn riêng, không gộp ngày liền nhau;
// "one": như "trip" nhưng chỉ có một khoảng, chạm tiếp là chọn lại từ đầu.
// anchor: ngày đi vừa chạm, đang chờ ngày về.
export function tapDay(
  { ranges, anchor }: Picked,
  day: string,
  mode: "trip" | "day" | "one",
): Picked {
  const sorted = (list: DateRange[]) => list.sort((a, b) => a.start.localeCompare(b.start));
  let tooLong = false;
  if (anchor && mode !== "day") {
    if (day === anchor) return { ranges: ranges.filter((r) => r.start !== anchor), anchor: null };
    const trip = day < anchor ? { start: day, end: anchor } : { start: anchor, end: day };
    if (countDays(trip) <= MAX_TRIP_DAYS) {
      // Trùm lên lựa chọn cũ thì thay nó: cùng một nơi không có hai khoảng chồng nhau.
      const apart = ranges.filter((r) => r.end < trip.start || r.start > trip.end);
      return { ranges: sorted([...apart, trip]), anchor: null };
    }
    tooLong = true;
  }
  const hit = mode !== "one" && ranges.find((r) => r.start <= day && day <= r.end);
  // Định chạm ngày về mà quá xa: chạm trúng lựa chọn cũ thì để yên, không phải ý muốn bỏ nó.
  if (hit && tooLong) return { ranges, anchor: null, tooLong };
  if (hit) return { ranges: ranges.filter((r) => r !== hit), anchor: null, tooLong };
  return {
    ranges: sorted([...(mode === "one" ? [] : ranges), { start: day, end: day }]),
    anchor: mode === "day" ? null : day,
    tooLong,
  };
}

// Tên kèo khi người tạo để trống "Tên chung của kèo": "Vũng Tàu, Đà Lạt hay Đà Nẵng" (tên kèo tối đa 60 ký tự).
export function titleFromPlaces(names: string[]): string {
  if (names.length < 2) return names[0] ?? "";
  const all = `${names.slice(0, -1).join(", ")} hay ${names[names.length - 1]}`;
  return all.length <= 60 ? all : `${names[0]} hay ${names.length - 1} nơi khác`;
}
