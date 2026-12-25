import type { MemberId } from "./types";
import { cleanLine, formatDateRange } from "./text";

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

export const MAX_PLAN_LINES = 30;
export const MAX_PLAN_TITLE = 80;

const BULLET = /^(?:[-–—•*+✓]\s*|\d{1,2}[.)]\s+)/u;
const EMOJI = /^(?:\p{Extended_Pictographic}\ufe0f?\s*)+/u; // "⏰ 7h Ăn sáng"
// "7:30", "7h", "7h30", "7g30", "7 giờ", "7 giờ 30 phút", "7h rưỡi", có thể kèm "sáng", "chiều"…
// Không nhận "7g" (gam), "2 người".
const TIME =
  /^(\d{1,2})(?:[:hg.](\d{2})|h|\s*giờ(?:\s*(\d{2}))?)(?:\s*(rưỡi)|\s*(?:phút|p|'))?(?![\p{L}\p{N}])(?:\s*(sáng|trưa|chiều|tối|đêm)(?![\p{L}\p{N}]))?/iu;
// "7h - 9h", "7h30 → 9": lấy giờ đầu, giữ nguyên cả dòng để không mất giờ kết thúc.
const RANGE = /^\s*(?:[-–—~→]|->|đến|tới)\s*\d/iu;
const ODD_MINUTE = /^(\d{1,2})([:h])(\d)(?![\p{L}\p{N}])/iu; // "7h5"
// "7.30 Cà phê" là giờ, nhưng "24.12 Noel", "20.10 Tặng hoa" (ngày), "15.10.2026", "2.50 triệu", "1.50 kg" thì không: có dấu
// chấm mà không chắc thì để nguyên chữ, cũng không báo giờ sai. Có "sáng", "chiều"… đi kèm thì chắc là giờ.
const DOTTED = /^\d{1,2}\./;
const DOTTED_DATE = /^(?:1[3-9]|2\d|3[01])\.(?:0[1-9]|1[0-2])(?!\d)/;
const NOT_CLOCK =
  /^(?:[.,]\d|\s*%|\s*(?:triệu|tr|nghìn|ngàn|k|tỷ|tỉ|đ|₫|\$|đô|vnd|usd|kg|ký|kí|cân|g|km|mét|m|lít|l)(?![\p{L}\p{N}]))/iu;
const BAD_TIME = "Giờ chưa đúng nên sẽ lưu không có giờ";
// "8h kém 15", "7:30 PM", "7h 30 người": không chắc là mấy giờ.
const UNSURE = /^\s*(?:kém(?!\p{L})|[ap]m(?!\p{L})|\d{2})/iu;

// Thêm nhiều việc một lúc (US-35): mỗi dòng một việc, giờ ở đầu dòng thì tách ra. Không chắc là giờ thì để nguyên chữ.
// badTime: câu báo ở màn xem trước khi rõ ràng là giờ mà số sai ("25h", "7h99") hoặc thiếu một số phút ("7h5").
export function parsePlanLines(
  text: string,
  withTime: boolean, // việc chuẩn bị không có giờ
): { time: string | null; title: string; badTime?: string }[] {
  return text
    .split(/\r?\n/)
    .map((line) => cleanLine(cleanLine(line).replace(BULLET, "")))
    .filter((line) => /[\p{L}\p{N}]/u.test(line)) // dòng trống, dòng kẻ "---"
    .map((line) => {
      const bare = line.replace(EMOJI, "");
      const m = withTime ? TIME.exec(bare) : null;
      if (!m) {
        const odd = withTime ? ODD_MINUTE.exec(bare) : null;
        if (!odd) return { time: null, title: line };
        const [, h, sep, digit] = odd;
        const guess = [
          `${h}${sep}0${digit}`,
          ...("12345".includes(digit) ? [`${h}${sep}${digit}0`] : []),
        ];
        const badTime =
          Number(h) > 23
            ? BAD_TIME
            : `Giờ chưa rõ (gõ ${guess.join(" hoặc ")}), nên sẽ lưu không có giờ`;
        return { time: null, title: line, badTime };
      }
      const rest = bare.slice(m[0].length);
      const dotted = DOTTED.test(bare);
      if (dotted && !m[5] && (NOT_CLOCK.test(rest) || DOTTED_DATE.test(bare)))
        return { time: null, title: line };
      let hour = Number(m[1]);
      const part = m[5]?.toLowerCase();
      if ((part === "chiều" || part === "tối") && hour < 12) hour += 12;
      else if (part === "tối" && hour === 12) hour = 0;
      if (part === "trưa" && hour < 4) hour += 12;
      if (part === "đêm" && hour >= 8 && hour <= 12) hour = (hour + 12) % 24;
      const minute = m[4] ? "30" : (m[2] ?? m[3] ?? "00");
      if (hour > 23 || Number(minute) > 59)
        return dotted
          ? { time: null, title: line }
          : { time: null, title: line, badTime: BAD_TIME };
      if (UNSURE.test(rest)) return { time: null, title: line };
      const title = RANGE.test(rest) ? line : rest.replace(/^[\s:,.|)–—-]+/u, "");
      if (!title) return { time: null, title: line };
      return { time: `${String(hour).padStart(2, "0")}:${minute}`, title };
    });
}

// Nút chia sẻ của TikTok, Facebook hay copy cả câu kèm link: lấy link, bỏ dấu câu dính ở cuối.
export function firstLink(text: string): string {
  const link = text.match(/https:\/\/\S+/i)?.[0].replace(/[.,;:!?"'”»]+$/, "");
  if (!link) return text;
  return (link.includes("(") ? link : link.replace(/\)+$/, "")).replace(/^https/i, "https");
}
