"use client";

import { useState } from "react";

const WEEK = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

// Lịch tháng chọn nhiều ngày (S1, G12: sang được tháng sau). Ngày trước `minDate` không chọn mới được.
export function Calendar({
  selected,
  onToggle,
  minDate,
}: {
  selected: ReadonlySet<string>;
  onToggle: (day: string) => void;
  minDate: string;
}) {
  // Mở ở tháng của ngày đã chọn sớm nhất (chế độ sửa kèo), không thì tháng của minDate. Lùi được tới tháng sớm hơn trong hai.
  const firstSelected = [...selected].sort()[0];
  const floor = firstSelected && firstSelected < minDate ? firstSelected : minDate;
  const [minY, minM] = floor.split("-").map(Number);
  const [startY, startM] = (firstSelected ?? minDate).split("-").map(Number);
  const [view, setView] = useState({ y: startY, m: startM });
  const first = new Date(Date.UTC(view.y, view.m - 1, 1));
  const daysInMonth = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7; // T2 là cột đầu
  const cells = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const canGoBack = view.y > minY || (view.y === minY && view.m > minM);
  const move = (delta: number) =>
    setView((v) => {
      const total = v.y * 12 + (v.m - 1) + delta;
      return { y: Math.floor(total / 12), m: (total % 12) + 1 };
    });

  return (
    <div className="rounded-card border border-border bg-surface p-3">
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
          const on = selected.has(iso);
          const past = iso < minDate;
          return (
            <button
              key={iso}
              type="button"
              // Ngày đã qua không chọn mới được, nhưng ngày đã chọn (kèo cũ) vẫn bỏ được (US-08).
              disabled={past && !on}
              aria-pressed={on}
              aria-label={`Ngày ${day}/${view.m}`}
              onClick={() => onToggle(iso)}
              className={`mx-auto flex size-11 items-center justify-center rounded-full text-body ${
                on ? "bg-primary font-extrabold text-on-primary" : past ? "text-border-strong" : ""
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Ngày đã chọn → các khoảng liên tiếp (mỗi khoảng tối đa 14 ngày) cho createTrip.
export function toRanges(days: Iterable<string>): { start: string; end: string }[] {
  const sorted = [...days].sort();
  const ranges: { start: string; end: string }[] = [];
  const next = (iso: string) =>
    new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  for (const day of sorted) {
    const last = ranges[ranges.length - 1];
    const length = last
      ? (Date.parse(`${last.end}T00:00:00Z`) - Date.parse(`${last.start}T00:00:00Z`)) / 86_400_000
      : 0;
    if (last && next(last.end) === day && length < 13) last.end = day;
    else ranges.push({ start: day, end: day });
  }
  return ranges;
}

// "14–15, 21–22, 28–29/11"; qua tháng: "28–29/11, 5–6/12", khoảng qua tháng "30/11–1/12".
export function summarizeRanges(ranges: { start: string; end: string }[]): string {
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
