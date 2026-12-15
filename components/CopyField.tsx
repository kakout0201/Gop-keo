"use client";

import { useState } from "react";
import { copyText } from "@/components/CopyButton";

// Một dòng của bảng chuyển khoản ở S10 (E1): nhãn, giá trị hiển thị, nút copy giá trị trơn (số tiền "870000").
export function CopyField({
  label,
  display,
  value,
}: {
  label: string;
  display: string;
  value?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex min-h-11 items-center gap-3 py-1">
      <dt className="w-[84px] shrink-0 text-caption text-text-muted">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-0 flex-1 font-extrabold break-words tabular-nums">{display}</span>
        {value !== undefined ? (
          <button
            type="button"
            aria-label={`Copy ${label.toLowerCase()}`}
            onClick={async () => {
              if (await copyText(value)) {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1_500);
              }
            }}
            className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full whitespace-nowrap text-primary-text"
          >
            {copied ? (
              <span className="text-caption font-extrabold">Đã copy</span>
            ) : (
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="9" y="9" width="11" height="11" rx="2" />
                <path d="M5 15V5a2 2 0 0 1 2-2h8" />
              </svg>
            )}
          </button>
        ) : (
          <span aria-hidden="true" className="size-11 shrink-0" />
        )}
      </dd>
    </div>
  );
}
