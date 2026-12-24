"use client";

import type { DateRange } from "@/lib/domain/trip-options";

const WEEK = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

export type Month = { y: number; m: number };
export function monthOf(day: string): Month {
  const [y, m] = day.split("-").map(Number);
  return { y, m };
}

// Lịch tháng (S1, G12: sang được tháng sau). Dải nhiều ngày: hai đầu là chấm đậm, ở giữa tô nhạt. Ngày trước `minDate`
// không chọn mới được. Tháng do form giữ, để thêm nơi đi khác thì lịch vẫn ở tháng vừa xem.
export function Calendar({
  ranges,
  anchor,
  onTap,
  minDate,
  month: view,
  onMonth,
}: {
  ranges: DateRange[];
  anchor: string | null; // ngày đi đang chờ chạm ngày về
  onTap: (day: string) => void;
  minDate: string;
  month: Month;
  onMonth: (month: Month) => void;
}) {
  const firstDay = ranges[0]?.start;
  const { y: minY, m: minM } = monthOf(firstDay && firstDay < minDate ? firstDay : minDate);
  const first = new Date(Date.UTC(view.y, view.m - 1, 1));
  const daysInMonth = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7; // T2 là cột đầu
  const cells = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const canGoBack = view.y > minY || (view.y === minY && view.m > minM);
  const move = (delta: number) => {
    const total = view.y * 12 + (view.m - 1) + delta;
    onMonth({ y: Math.floor(total / 12), m: (total % 12) + 1 });
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => move(-1)}
          disabled={!canGoBack}
          aria-label="Tháng trước"
          className="flex size-11 items-center justify-center rounded-full disabled:opacity-30"
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="font-extrabold">
          Tháng {view.m}/{view.y}
        </span>
        <button
          type="button"
          onClick={() => move(1)}
          aria-label="Tháng sau"
          className="flex size-11 items-center justify-center rounded-full"
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-caption font-bold text-text-muted">
        {WEEK.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {cells.map((day, i) => {
          if (day === null) return <span key={`blank-${i}`} />;
          const iso = isoDay(view.y, view.m, day);
          const range = ranges.find((r) => r.start <= iso && iso <= r.end);
          const past = iso < minDate;
          const isEnd = range && (range.start === iso || range.end === iso);
          const band =
            range && range.start !== range.end
              ? `bg-primary-soft ${range.start === iso ? "rounded-l-full" : ""} ${range.end === iso ? "rounded-r-full" : ""}`
              : "";
          return (
            <span key={iso} className={band}>
              <button
                type="button"
                // Ngày đã qua không chọn mới được, nhưng ngày đã chọn (kèo cũ) vẫn bỏ được (US-08).
                disabled={past && !range}
                aria-pressed={!!range}
                aria-label={`Ngày ${day}/${view.m}`}
                onClick={() => onTap(iso)}
                className={`mx-auto flex h-11 w-full max-w-11 items-center justify-center rounded-full text-body ${
                  isEnd
                    ? "bg-primary font-extrabold text-on-primary"
                    : range
                      ? "font-extrabold"
                      : past
                        ? "text-border-strong"
                        : ""
                } ${iso === anchor ? "outline-2 outline-offset-2 outline-primary" : ""}`}
              >
                {day}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

// "14–15, 21–22, 28–29/11"; qua tháng: "28–29/11, 5–6/12", khoảng qua tháng "30/11–1/12".
export function summarizeRanges(ranges: DateRange[]): string {
  const parts: string[] = [];
  let group: string[] = [];
  let groupMonth = "";
  const flush = () => {
    if (group.length) parts.push(`${group.join(", ")}/${groupMonth}`);
    group = [];
  };
  for (const r of ranges) {
    const [, sm, sd] = r.start.split("-").map(Number);
    const [, em, ed] = r.end.split("-").map(Number);
    if (sm !== em) {
      flush();
      parts.push(`${sd}/${sm}–${ed}/${em}`);
      continue;
    }
    if (String(sm) !== groupMonth) {
      flush();
      groupMonth = String(sm);
    }
    group.push(sd === ed ? `${sd}` : `${sd}–${ed}`);
  }
  flush();
  return parts.join(", ");
}
