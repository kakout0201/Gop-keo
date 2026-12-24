"use client";

import { useId, useState, useTransition, type RefObject } from "react";
import { addPlanItems } from "@/lib/actions/plan";
import { MAX_PLAN_LINES, MAX_PLAN_TITLE, parsePlanLines, type PlanDay } from "@/lib/domain/plan";
import { Chip } from "@/components/Chip";

// Thêm nhiều việc một lúc (US-35): mỗi dòng một việc, xem trước đúng những gì sẽ lưu.
export function PlanBulkForm({
  slug,
  dayNo: initialDay,
  text: initialText,
  days,
  busyRef,
  draftRef,
  onClose,
}: {
  slug: string;
  dayNo: number;
  text: string;
  days: PlanDay[];
  busyRef: RefObject<boolean>;
  draftRef: RefObject<string>;
  onClose: () => void;
}) {
  const uid = useId();
  const [dayNo, setDayNo] = useState(initialDay);
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const items = parsePlanLines(text, dayNo !== 0);

  const discard = () => {
    draftRef.current = "";
    onClose();
  };

  const submit = () => {
    if (busyRef.current) return;
    const long = items.find((i) => i.title.length > MAX_PLAN_TITLE);
    if (!items.length || items.length > MAX_PLAN_LINES || long) {
      setError(
        long
          ? `Dòng "${long.title.slice(0, 20)}…" dài quá ${MAX_PLAN_TITLE} ký tự, bạn viết ngắn lại nhé.`
          : items.length
            ? `Mỗi lần thêm tối đa ${MAX_PLAN_LINES} việc.`
            : "Ghi ít nhất một việc nhé.",
      );
      return;
    }
    busyRef.current = true;
    setError(null);
    startTransition(async () => {
      const result = await addPlanItems({ slug, dayNo, items }).catch(() => null);
      busyRef.current = false;
      if (result?.ok) return discard();
      // Có thể server đã lưu rồi mới rớt mạng: hàm SQL bỏ qua loạt y hệt nên bấm lại không bị thêm hai lần.
      setError(result?.error.message ?? "Mất kết nối. Bạn bấm lại nhé, không bị thêm hai lần đâu.");
    });
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-extrabold">Ngày nào</legend>
        <div className="flex flex-wrap gap-2">
          {days.map((d) => (
            <Chip
              key={d.dayNo}
              type="radio"
              name={`${uid}day`}
              on={dayNo === d.dayNo}
              onChange={() => setDayNo(d.dayNo)}
            >
              {d.dayNo === 0 ? "Chuẩn bị" : `Ngày ${d.dayNo}`}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}lines`} className="font-extrabold">
          Mỗi dòng một việc{" "}
          {dayNo === 0 ? null : (
            <span className="font-normal text-text-muted">(có giờ thì ghi ở đầu dòng)</span>
          )}
        </label>
        <textarea
          id={`${uid}lines`}
          rows={6}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            draftRef.current = e.target.value;
          }}
          placeholder={
            dayNo === 0
              ? "Đặt phòng\nThuê xe máy\nMang loa"
              : "7h30 Ăn sáng\n9h Đi tắm biển\nChụp hình ở hải đăng"
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${uid}error` : undefined}
          className={`w-full rounded-input border-[1.5px] bg-surface px-4 py-3 ${error ? "border-danger" : "border-border-strong"}`}
        />
      </div>
      {items.length ? (
        <section aria-label="Xem trước" className="rounded-input bg-surface-muted px-4 py-2">
          <ul>
            {items.slice(0, MAX_PLAN_LINES).map((i, n) => (
              <li key={n} className="flex gap-3 py-1">
                {dayNo === 0 ? null : (
                  <span className="w-12 shrink-0 font-extrabold tabular-nums">{i.time ?? "–"}</span>
                )}
                <span className="min-w-0 flex-1">
                  {i.title}
                  {i.badTime ? (
                    <span className="block text-caption font-bold text-danger">
                      Giờ chưa đúng nên sẽ lưu không có giờ
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {error ? (
        <p id={`${uid}error`} role="alert" className="text-caption font-bold text-danger">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="flex h-14 shrink-0 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
      >
        {pending ? "Đang lưu…" : items.length ? `Thêm ${items.length} việc` : "Thêm"}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={discard}
        className="flex h-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
      >
        Thôi
      </button>
    </form>
  );
}
