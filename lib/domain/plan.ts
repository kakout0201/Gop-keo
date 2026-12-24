import type { MemberId } from "./types";
import { formatDateRange } from "./text";

// Lịch trình (PRD R18). dayNo đếm theo ngày của chuyến đi; 0 = việc cần chuẩn bị trước khi đi.

export type PlanItem = {
  id: string;
  dayNo: number;
  time: string | null; // "HH:MM"
  title: string;
  note: string | null;
  url: string | null;
  assigneeId: MemberId | null;
  done: boolean;
  version: number;
};
export type PlanDay = { dayNo: number; label: string; isToday: boolean; items: PlanItem[] };
export type DateRange = { start: string; end: string };

export const MAX_PLAN_DAY = 14;
const DAY_MS = 86_400_000;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY_MS);
const addDays = (day: string, n: number) =>
  new Date(utc(day) + n * DAY_MS).toISOString().slice(0, 10);

// Đã chốt: đủ số ngày đã chốt, có ngày tháng. Đang vote: đủ cho lựa chọn dài nhất, chưa có ngày tháng.
// Mục nằm ngoài số ngày đó (chốt ngắn hơn lúc lên lịch) vẫn hiện, không mất.
export function planDays(
  items: readonly PlanItem[], // theo thứ tự thêm vào
  closed: DateRange | null,
  options: readonly DateRange[],
  today: string,
): PlanDay[] {
  const length = Math.max(
    ...(closed ? [closed] : options).map((r) => daysBetween(r.start, r.end) + 1),
    1,
  );
  const last = Math.max(length, ...items.map((i) => i.dayNo));
  return Array.from({ length: last + 1 }, (_, dayNo) => {
    const date = closed && dayNo > 0 && dayNo <= length ? addDays(closed.start, dayNo - 1) : null;
    return {
      dayNo,
      label:
        dayNo === 0
          ? "Chuẩn bị"
          : date
            ? `Ngày ${dayNo} · ${formatDateRange(date, date)}`
            : closed
              ? `Ngày ${dayNo} · ngoài ngày đã chốt`
              : `Ngày ${dayNo}`,
      isToday: date === today,
      // Có giờ xếp trước theo giờ; chưa có giờ nằm cuối theo thứ tự thêm (sort giữ thứ tự khi bằng nhau).
      items: items
        .filter((i) => i.dayNo === dayNo)
        .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99")),
    };
  });
}

// Nhãn cạnh ngày đã chốt: "Còn 5 ngày" → "Hôm nay" hoặc "Ngày 2/3" → hết chuyến thì thôi.
export function tripCountdown(closed: DateRange, today: string): string | null {
  const until = daysBetween(today, closed.start);
  if (until > 0) return until === 1 ? "Ngày mai đi" : `Còn ${until} ngày`;
  const length = daysBetween(closed.start, closed.end) + 1;
  const dayNo = 1 - until;
  if (dayNo > length) return null;
  return length === 1 ? "Hôm nay" : `Ngày ${dayNo}/${length}`;
}

// Tin copy vào Zalo: bỏ ngày trống; việc chuẩn bị đã xong thì có dấu ✓.
export function planText(
  tripTitle: string,
  days: readonly PlanDay[],
  nameOf: (id: MemberId) => string,
  link: string,
): string {
  const line = (i: PlanItem) =>
    `${i.done && i.dayNo === 0 ? "✓" : "-"} ${i.time ? `${i.time} ` : ""}${i.title}${i.assigneeId ? ` (${nameOf(i.assigneeId)} lo)` : ""}`;
  const blocks = days
    .filter((d) => d.items.length)
    .map((d) => [d.label, ...d.items.map(line)].join("\n"));
  return [`Lịch trình ${tripTitle}`, ...blocks, `Xem và sửa: ${link}`].join("\n\n");
}
