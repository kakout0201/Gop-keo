"use client";

import { useId, useState } from "react";
import { findBank, POPULAR_BANKS, searchBanks, type Bank } from "@/lib/domain/banks";
import { Chip } from "@/components/Chip";

// S9: 8 ngân hàng hay dùng chạm một lần, còn lại gõ tìm (AC-12.8). Ngân hàng đang chọn luôn hiện, đứng đầu nếu ngoài danh sách.
export function BankPicker({
  value,
  onChange,
  disabled,
  error,
}: {
  value: string;
  onChange: (bin: string) => void;
  disabled: boolean;
  error?: string;
}) {
  const uid = useId();
  const [query, setQuery] = useState("");
  const found = query.trim() ? searchBanks(query) : null;
  const banks: readonly Bank[] = found?.banks ?? POPULAR_BANKS;
  const selected = findBank(value);
  const shown = selected && !banks.includes(selected) ? [selected, ...banks] : banks;

  return (
    <fieldset
      disabled={disabled}
      aria-labelledby={`${uid}label`}
      aria-describedby={error ? `${uid}error` : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      <span id={`${uid}label`} className="font-extrabold">
        Ngân hàng
      </span>
      <input
        type="search"
        autoComplete="off"
        aria-label="Tìm ngân hàng"
        placeholder="Tìm ngân hàng, VD: vcb, agri"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // Enter trong ô tìm không gửi form; chỉ chọn luôn khi chắc chắn, còn lại phải chạm chip. Đang gõ dấu (IME) thì bỏ qua.
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (found?.sure) onChange(found.sure.bin);
        }}
        className={`h-12 w-full rounded-input border-[1.5px] bg-surface px-4 disabled:bg-surface-muted ${error ? "border-danger" : "border-border-strong"}`}
      />
      <div role="radiogroup" aria-labelledby={`${uid}label`} className="flex flex-wrap gap-2">
        {shown.map((b) => (
          <Chip
            key={b.bin}
            type="radio"
            name={`${uid}bank`}
            on={b.bin === value}
            onChange={() => onChange(b.bin)}
          >
            {b.shortName}
          </Chip>
        ))}
      </div>
      <p role="status" className="text-caption text-text-muted empty:hidden">
        {found?.banks.length === 0 ? "Không tìm thấy ngân hàng này. Thử tên khác nhé." : null}
      </p>
      {error ? (
        <p id={`${uid}error`} className="text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
