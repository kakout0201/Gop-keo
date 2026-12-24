"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { closeTrip } from "@/lib/actions/trip";
import { ErrorBanner } from "@/components/ErrorBanner";
import { placeFits } from "@/lib/view/sections/closing";
import { pickCount } from "@/lib/view/vote-text";

export type CloseOption = {
  id: string;
  title: string;
  detail?: string;
  short: string; // ở dòng tóm tắt trên nút
  votes?: number;
  top: boolean; // "★ Nhiều người chọn nhất"
};

type InPlace = CloseOption & { destination: string | null };

// S5 Chốt kèo (P07, US-06): chọn đúng 1 ngày và 1 chỗ (nếu có), chọn sẵn nhiều phiếu nhất.
// Kèo nhiều nơi: chỉ hiện chỗ ở của nơi đang chọn (R2), đổi nơi thì chọn lại chỗ ở.
export function CloseTripForm({
  slug,
  subline,
  note,
  dates,
  places,
  multi,
  defaultDateId,
}: {
  slug: string;
  subline: string;
  note: string | null;
  dates: (InPlace & { placeId: string | null })[]; // placeId: chỗ ở chọn sẵn cho nơi này
  places: InPlace[];
  multi: boolean; // chọn giữa nhiều nơi: được chốt mà chưa chọn chỗ ở
  defaultDateId: string;
}) {
  const router = useRouter();
  const [dateId, setDateId] = useState(defaultDateId);
  const chosenDate = dates.find((d) => d.id === dateId);
  const [placeId, setPlaceId] = useState(chosenDate?.placeId ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const here = places.filter((p) => placeFits(p, chosenDate?.destination ?? null));
  const chosenPlace = here.find((p) => p.id === placeId);
  const pickDate = (id: string) => {
    const next = dates.find((d) => d.id === id)!;
    if (next.destination !== chosenDate?.destination) setPlaceId(next.placeId);
    setDateId(id);
  };

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const result = await closeTrip({
        slug,
        dateOptionId: dateId,
        placeOptionId: chosenPlace?.id ?? null,
      }).catch(() => null);
      if (!result) {
        setError("Mất kết nối, chưa chốt được. Bạn thử lại nhé.");
        return;
      }
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      // replace: Back về màn chốt đã hết tác dụng thì Next nhớ lần chuyển hướng đó, mở lại vote xong không vào S5 được nữa.
      router.replace(`/k/${slug}?da-chot=1`);
    });

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <header className="flex items-start gap-2">
        <Link
          href={`/k/${slug}`}
          aria-label="Quay lại trang kèo"
          className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <div className="flex flex-col gap-0.5 pt-1.5">
          <h1 className="text-title font-extrabold">Chốt kèo thôi!</h1>
          <p className="text-caption text-text-muted">{subline}</p>
        </div>
      </header>

      {note ? (
        <p className="rounded-card border border-border bg-surface px-4 py-3 text-body">{note}</p>
      ) : null}

      <OptionGroup
        legend={multi ? "Nơi đi và ngày" : "Ngày"}
        name="date"
        options={dates}
        value={dateId}
        onChange={pickDate}
      />
      {here.length ? (
        <OptionGroup
          legend={
            here.some((p) => p.destination) ? `Chỗ ở tại ${chosenDate?.destination}` : "Chỗ ở"
          }
          name="place"
          options={
            multi ? [...here, { id: "", title: "Chưa chọn chỗ ở", short: "", top: false }] : here
          }
          value={placeId ?? ""}
          onChange={(id) => setPlaceId(id || null)}
        />
      ) : null}

      <p className="text-caption text-text-muted">
        Chốt xong, cả nhóm thấy ngay {multi ? "nơi đi và ngày" : "ngày đi"}, rồi cùng lên lịch trình
        và ghi chi tiêu. Muốn đổi thì bạn mở lại được.
      </p>

      {error ? <ErrorBanner message={error} /> : null}

      <div className="mt-auto flex flex-col gap-3 pt-2">
        <p className="text-center font-extrabold">
          {[chosenDate?.short, chosenPlace?.short].filter(Boolean).join(" · ")}
        </p>
        <button
          type="submit"
          disabled={pending}
          className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
        >
          {pending ? "Đang chốt…" : "Chốt kèo"}
        </button>
      </div>
    </form>
  );
}

function OptionGroup({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: CloseOption[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-heading font-extrabold">{legend}</legend>
      {options.map((o) => {
        const checked = o.id === value;
        return (
          <label
            key={o.id}
            className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-card border px-3 py-3 ${
              checked ? "border-primary-line bg-primary-soft" : "border-border bg-surface"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={o.id}
              checked={checked}
              onChange={() => onChange(o.id)}
              className="size-6 shrink-0 accent-primary"
            />
            <span className="flex flex-1 flex-col">
              <span className={checked ? "font-extrabold" : ""}>{o.title}</span>
              {o.detail || o.top ? (
                <span className="text-caption text-text-muted">
                  {o.detail}
                  {o.top ? (
                    <b className="block font-extrabold text-primary-text">
                      ★ Nhiều người chọn nhất
                    </b>
                  ) : null}
                </span>
              ) : null}
            </span>
            {o.votes === undefined ? null : (
              <span className="shrink-0 text-caption text-text-muted">{pickCount(o.votes)}</span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
