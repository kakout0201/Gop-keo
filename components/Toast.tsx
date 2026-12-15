"use client";

import { useEffect } from "react";

// Thông báo ngắn ở mép trên, tự ẩn sau 2,5 giây. Không đặt dưới đáy: nút chính của mọi màn nằm ở đó và sẽ bị che.
export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDone, 2_500);
    return () => window.clearTimeout(timer);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-40 mx-auto flex w-fit max-w-[min(398px,calc(100%-32px))] items-center gap-2 rounded-full bg-text px-4 py-2.5 font-bold text-on-primary shadow-[0_6px_18px_rgba(42,29,20,0.25)]"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      >
        <path d="M5 12l5 5L20 7" />
      </svg>
      {message}
    </div>
  );
}
