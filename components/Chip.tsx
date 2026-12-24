import type { ReactNode } from "react";

// Ô chọn thật nằm trong suốt phủ cả chip: bàn phím (mũi tên, dấu cách) và trình đọc màn hình chạy sẵn.
export function Chip({
  type,
  name,
  on,
  onChange,
  children,
}: {
  type: "radio" | "checkbox";
  name?: string;
  on: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`relative flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] px-3.5 font-extrabold has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${
        on ? "border-primary bg-primary-soft" : "border-border-strong bg-surface"
      }`}
    >
      <input
        type={type}
        name={name}
        checked={on}
        onChange={onChange}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {on ? (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        >
          <path d="M5 12l5 5L20 7" />
        </svg>
      ) : null}
      {children}
    </label>
  );
}
