"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";

// US-22: giải thích vì sao tôi chuyển cho người này (gộp nợ). Câu chữ do server dựng sẵn (AC-22.2, AC-22.3).
export function BreakdownSheet({
  items,
  paidLine,
  totalLine,
  transferLines,
  manyPayers,
  partPaid,
  refund,
}: {
  items: string[];
  paidLine: string | null;
  totalLine: string;
  transferLines: string[];
  manyPayers: boolean; // từ 2 người trở lên đã ứng tiền
  partPaid: boolean; // đã chuyển một phần cho người này
  refund: boolean; // tôi phải hoàn lại tiền người này chuyển thừa
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className="text-caption text-text-muted">
        {refund
          ? "Người này đã chuyển cho bạn nhiều hơn phần họ phải trả."
          : manyPayers
            ? `Nhiều người đã trả tiền chung. App tính gộp để bạn chuyển ít lần nhất.${
                partPaid ? " Số này đã trừ phần bạn đã chuyển." : ""
              }`
            : partPaid
              ? "Đây là phần còn lại của bạn, đã trừ số bạn đã chuyển."
              : "Đây là phần của bạn ở tất cả các khoản, cộng lại."}{" "}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 font-extrabold text-primary-text underline"
        >
          Xem chi tiết
        </button>
      </p>
      <BottomSheet open={open} onClose={() => setOpen(false)} labelledBy="breakdown-title">
        <h2 id="breakdown-title" className="text-title font-extrabold">
          {refund ? "Vì sao bạn hoàn lại số này?" : "Vì sao bạn chuyển số này?"}
        </h2>
        <ul className="flex flex-col gap-1.5">
          {items.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {paidLine ? <p className="font-bold">{paidLine}</p> : null}
        <p className="rounded-input bg-surface-muted px-3 py-2 font-bold">{totalLine}</p>
        <ul className="flex flex-col gap-1">
          {transferLines.map((line) => (
            <li key={line} className="font-extrabold">
              {line}
            </li>
          ))}
        </ul>
        {!refund && (manyPayers || !partPaid) ? (
          <p className="text-caption text-text-muted">
            {manyPayers
              ? "Thay vì chuyển riêng cho từng người đã trả, app gom lại để mỗi người chuyển ít lần nhất. Tổng tiền không đổi."
              : "Bạn chỉ cần chuyển một lần cho tất cả các khoản."}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-extrabold"
        >
          Đóng
        </button>
      </BottomSheet>
    </>
  );
}
