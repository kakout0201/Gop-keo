"use client";

import { BottomSheet } from "@/components/BottomSheet";

// Hộp xác nhận dạng bottom sheet: tiêu đề, một câu giải thích, nút đồng ý và nút "Thôi".
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  pending = false,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  pending?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="confirm-dialog-title">
      <h2 id="confirm-dialog-title" className="text-title font-extrabold">
        {title}
      </h2>
      <p className="text-body">{body}</p>
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={onConfirm}
        className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
      >
        Thôi
      </button>
    </BottomSheet>
  );
}
