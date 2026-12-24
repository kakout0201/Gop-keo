"use client";

import { useId, useState } from "react";
import { Calendar, type Month } from "@/components/Calendar";
import { Chip } from "@/components/Chip";
import { formatDateRange } from "@/lib/domain/text";
import { countDays, tapDay, type DateRange } from "@/lib/domain/trip-options";

// Chọn ngày ở S1 (R2, AC-01.10): lịch + danh sách các lựa chọn đã chọn, mỗi lựa chọn bỏ riêng được.
// one: "Đã chốt ngày đi rồi", chỉ một khoảng ngày.
export function DateOptionPicker({
  ranges,
  onChange,
  one = false,
  singleDays,
  onSingleDays,
  minDate,
  month,
  onMonth,
}: {
  ranges: DateRange[];
  onChange: (ranges: DateRange[]) => void;
  one?: boolean;
  singleDays: boolean; // "Đi trong ngày"; form giữ, để đóng mở thẻ nơi đi không mất
  onSingleDays: (single: boolean) => void;
  minDate: string;
  month: Month;
  onMonth: (month: Month) => void;
}) {
  const group = useId();
  const [anchor, setAnchor] = useState<string | null>(null);
  const [tooLong, setTooLong] = useState(false);
  // Lựa chọn vừa bị bỏ hoặc đổi từ ngoài (đổi tình huống, bấm "Bỏ"): không còn chờ ngày về.
  const waiting = ranges.some((r) => r.start === anchor && r.end === anchor) ? anchor : null;
  const mode = one ? "one" : singleDays ? "day" : "trip";

  const tap = (day: string) => {
    const next = tapDay({ ranges: [...ranges], anchor: waiting }, day, mode);
    setAnchor(next.anchor);
    setTooLong(!!next.tooLong);
    onChange(next.ranges);
  };
  const pickMode = (single: boolean) => {
    onSingleDays(single);
    setAnchor(null);
    setTooLong(false);
  };

  return (
    <div className="flex flex-col gap-2">
      {one ? null : (
        <div role="radiogroup" aria-label="Kiểu chọn ngày" className="flex flex-wrap gap-2">
          <Chip type="radio" name={group} on={!singleDays} onChange={() => pickMode(false)}>
            Đi nhiều ngày
          </Chip>
          <Chip type="radio" name={group} on={singleDays} onChange={() => pickMode(true)}>
            Đi trong ngày
          </Chip>
        </div>
      )}
      <p role="status" className="text-caption text-text-muted">
        {tooLong
          ? one
            ? "Mỗi chuyến dài tối đa 14 ngày, nên app tính lại từ ngày bạn vừa chạm."
            : "Mỗi chuyến dài tối đa 14 ngày, nên app tính ngày vừa chạm là lựa chọn khác."
          : waiting
            ? `Đi ${formatDateRange(waiting, waiting)}. Chạm tiếp ngày về, đi trong ngày thì thôi.`
            : mode === "day"
              ? "Mỗi ngày bạn chạm là một lựa chọn riêng."
              : one
                ? "Chạm ngày đi, rồi chạm ngày về."
                : "Chạm ngày đi, rồi chạm ngày về. Thêm bao nhiêu lựa chọn cũng được."}
      </p>
      <Calendar
        ranges={ranges}
        anchor={waiting}
        onTap={tap}
        minDate={minDate}
        month={month}
        onMonth={onMonth}
      />
      {ranges.length ? (
        <ul aria-label="Ngày đã chọn" className="flex flex-col">
          {ranges.map((r) => {
            const label = formatDateRange(r.start, r.end);
            return (
              <li
                key={r.start}
                className="flex min-h-11 items-center justify-between gap-3 border-t border-border"
              >
                <span>
                  <b>{label}</b>
                  <span className="text-text-muted">
                    {" "}
                    · {r.start === r.end ? "trong ngày" : `${countDays(r)} ngày`}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Bỏ ${label}`}
                  onClick={() => onChange(ranges.filter((o) => o !== r))}
                  className="min-h-11 min-w-11 font-bold text-primary-text underline"
                >
                  Bỏ
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-text-muted">Chưa chọn ngày nào</p>
      )}
    </div>
  );
}
