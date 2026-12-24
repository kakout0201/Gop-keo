"use client";

import { useState } from "react";
import { AmountSuggestions } from "@/components/AmountSuggestions";
import { groupDigits, parseVndText } from "@/lib/domain/money";

export type PlaceDraft = { id?: string; name: string; price: string; url: string };
const MAX_PRICE = 1_000_000_000;
const emptyPlace = (): PlaceDraft => ({ name: "", price: "", url: "" });
const input =
  "h-12 w-full rounded-input border-[1.5px] border-border-strong bg-surface px-4 text-body outline-none focus:border-primary";

// Lỗi của các chỗ ở đang nhập, null = gửi được. Kiểm ở máy để mở đúng nơi đi có chỗ sai.
export function placeError(places: PlaceDraft[]): string | null {
  if (places.some((p) => !p.name.trim() && (p.price.trim() || p.url.trim())))
    return "Có chỗ ở đã nhập giá hoặc link mà chưa có tên";
  if (places.some((p) => p.price.trim() && parseVndText(p.price) === null))
    return "Giá mỗi đêm chưa đúng, nhập như 2.800.000";
  const prices = places.map((p) => parseVndText(p.price) ?? 0);
  if (prices.some((v) => v > 0 && v < 1000)) return "Giá chỗ ở tối thiểu 1.000 ₫";
  if (prices.some((v) => v > MAX_PRICE)) return "Giá chỗ ở tối đa 1 tỷ đồng";
  if (places.some((p) => p.url.trim() && !p.url.trim().startsWith("https://")))
    return "Link chỗ ở cần bắt đầu bằng https://";
  return null;
}

// Chỗ ở của một nơi đi ở S1: thu gọn một dòng, mở ra nhập tên, giá mỗi đêm, link. Có lỗi thì tự mở.
export function PlaceFields({
  places,
  onChange,
  max,
  where,
  error,
}: {
  places: PlaceDraft[];
  onChange: (places: PlaceDraft[]) => void;
  max: number;
  where?: string; // tên nơi đi, khi kèo có nhiều nơi
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const edit = (i: number, change: Partial<PlaceDraft>) =>
    onChange(places.map((p, j) => (j === i ? { ...p, ...change } : p)));

  if (!open && !error)
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          if (places.length === 0) onChange([emptyPlace()]);
        }}
        className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-dashed border-border-strong px-4 py-2 text-left"
      >
        {places.length ? (
          <>
            <span>
              <b>Chỗ ở{where ? ` tại ${where}` : ""}:</b> {places.length} chỗ
            </span>
            <span className="shrink-0 font-extrabold text-primary-text">Sửa</span>
          </>
        ) : (
          <span className="font-bold">
            + Thêm chỗ ở{where ? ` tại ${where}` : ""} (không bắt buộc)
          </span>
        )}
      </button>
    );

  return (
    <fieldset className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3">
      <legend className="px-1 text-caption font-extrabold">
        Chỗ ở{where ? ` tại ${where}` : ""} (không bắt buộc)
      </legend>
      {places.map((place, i) => (
        <div key={i} className="flex flex-col gap-2 border-b border-border pb-3 last:border-b-0">
          <input
            className={input}
            aria-label={`Tên chỗ ở ${i + 1}`}
            placeholder="VD: Homestay Biển Xanh"
            value={place.name}
            maxLength={80}
            onChange={(e) => edit(i, { name: e.target.value })}
          />
          <span aria-hidden="true" className="text-caption text-text-muted">
            Giá mỗi đêm
          </span>
          <input
            className={input}
            aria-label={`Giá mỗi đêm chỗ ở ${i + 1}`}
            placeholder="VD: 2.800.000"
            inputMode="numeric"
            value={place.price}
            onChange={(e) => edit(i, { price: e.target.value })}
            onBlur={() => {
              // Hiện đúng số sẽ lưu ("2800k" → 2.800.000). Toàn số 0 = chưa có giá: xóa trắng cho khỏi tưởng đã nhập.
              const value = parseVndText(place.price);
              if (value !== null) edit(i, { price: value ? groupDigits(String(value)) : "" });
            }}
          />
          <AmountSuggestions
            text={place.price}
            max={MAX_PRICE}
            onPick={(value) => edit(i, { price: groupDigits(String(value)) })}
          />
          <input
            className={input}
            aria-label={`Link chỗ ở ${i + 1}`}
            placeholder="https://... (không bắt buộc)"
            inputMode="url"
            value={place.url}
            onChange={(e) => edit(i, { url: e.target.value })}
          />
          <button
            type="button"
            className="min-h-11 self-start font-bold text-primary-text underline"
            onClick={() => onChange(places.filter((_, j) => j !== i))}
          >
            Bỏ chỗ ở này
          </button>
        </div>
      ))}
      {places.length < max ? (
        <button
          type="button"
          className="min-h-11 rounded-full border-[1.5px] border-border-strong font-bold"
          onClick={() => onChange([...places, emptyPlace()])}
        >
          + Thêm chỗ ở
        </button>
      ) : null}
      {error ? <p className="text-caption text-danger">{error}</p> : null}
    </fieldset>
  );
}
