import { formatVnd, suggestAmounts } from "@/lib/domain/money";

// Gõ "15" rồi chạm "150.000 ₫" thay vì bấm nhiều số 0 (AC-09.9). Không có gợi ý thì không chiếm chỗ.
export function AmountSuggestions({
  text,
  max,
  onPick,
}: {
  text: string;
  max: number;
  onPick: (value: number) => void;
}) {
  const values = suggestAmounts(text, max);
  if (values.length === 0) return null;
  return (
    <div role="group" aria-label="Gợi ý số tiền" className="flex flex-wrap gap-2">
      {values.map((value) => (
        <button
          key={value}
          type="button"
          onClick={(e) => {
            // Bàn phím (detail 0): chip sắp biến mất, trả con trỏ về ô số ngay phía trước.
            const field = e.currentTarget.parentElement?.previousElementSibling;
            if (e.detail === 0)
              (field?.querySelector("input") ?? (field as HTMLElement | null))?.focus();
            onPick(value);
          }}
          className="min-h-11 rounded-full border-[1.5px] border-border-strong bg-surface px-3.5 font-extrabold tabular-nums"
        >
          {formatVnd(value)}
        </button>
      ))}
    </div>
  );
}
