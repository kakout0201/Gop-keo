"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

// Thông báo ngắn ngay dưới phần tiêu đề trang, tự ẩn sau 2,5 giây. Không đặt dưới đáy: nút chính của mọi màn nằm ở đó và sẽ bị che.
export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Tiêu đề dài 1–3 dòng nên phải đo; đã cuộn qua tiêu đề thì về mép trên. Bỏ qua trang ẩn mà Next còn giữ.
  useLayoutEffect(() => {
    if (!box.current) return;
    const h1 = [...document.querySelectorAll<HTMLElement>("main h1")].find((h) => h.offsetParent);
    const bottom = (h1?.closest("header") ?? h1)?.getBoundingClientRect().bottom ?? 0;
    box.current.style.top = `${Math.max(16, bottom + 8)}px`;
  }, [message]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDone, 2_500);
    return () => window.clearTimeout(timer);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div
      ref={box}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-40 mx-auto flex w-fit max-w-[min(398px,calc(100%-32px))] items-center gap-2 rounded-full bg-text px-4 py-2.5 font-bold text-on-primary shadow-[0_6px_18px_rgba(42,29,20,0.25)]"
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
