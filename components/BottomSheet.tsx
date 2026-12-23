"use client";

import { useEffect, type ReactNode } from "react";

// Bottom sheet (tokens: bo trên 24, nền tối scrim). Bấm nền hoặc Esc để đóng.
export function BottomSheet({
  open,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label="Đóng"
        onClick={onClose}
        className="absolute inset-0 bg-scrim"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="relative flex max-h-[90dvh] w-full max-w-[430px] flex-col gap-4 overflow-y-auto rounded-t-[24px] bg-surface px-4 pt-3 pb-6 text-body text-text"
      >
        <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-border-strong" />
        {children}
      </div>
    </div>
  );
}
