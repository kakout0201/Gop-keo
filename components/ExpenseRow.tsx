import Link from "next/link";
import { CATEGORY_LABEL } from "@/lib/domain/categories";
import { formatVnd } from "@/lib/domain/money";
import { expenseLine } from "@/lib/view/expense-text";
import type { TripView } from "@/lib/view/types";

// Một khoản chi ở S8 (US-10, AC-10.1, AC-10.2, AC-11.1, AC-11.4): tên, số tiền, ai trả, chia mấy người, mỗi người bao nhiêu.
export function ExpenseRow({
  slug,
  expense,
  nameOf,
}: {
  slug: string;
  expense: TripView["expenses"][number];
  nameOf: (id: string) => string;
}) {
  const href = `/k/${slug}/chi-tieu/${expense.id}`;
  // Sửa được hay đã sửa thì đã có link tới trang khoản chi; còn lại chỉ cần khi mỗi người một phần khác nhau (AC-10.6).
  const viewOnly =
    !expense.canEdit &&
    !expense.edited &&
    (expense.excludedIds.length > 0 || expense.shares.some((s) => s.fixed));
  return (
    <li className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-extrabold">{expense.title}</span>
          {expense.category ? (
            <span className="rounded-full bg-primary-soft px-2 text-caption font-bold text-primary-text">
              {CATEGORY_LABEL[expense.category]}
            </span>
          ) : null}
          {expense.edited ? (
            <span className="rounded-full bg-surface-muted px-2 text-caption font-bold text-text-muted-strong">
              Đã sửa
            </span>
          ) : null}
        </span>
        <span className="font-extrabold whitespace-nowrap tabular-nums">
          {formatVnd(expense.amountVnd)}
        </span>
      </div>
      <p className="text-caption text-text-muted">{expenseLine(expense, nameOf)}</p>
      {expense.canEdit || expense.edited || viewOnly ? (
        <div className="flex justify-end gap-4">
          {expense.edited ? (
            <Link
              href={`${href}#lich-su`}
              aria-label={`Lịch sử khoản ${expense.title}`}
              className="flex min-h-11 items-center font-extrabold text-primary-text underline"
            >
              Lịch sử
            </Link>
          ) : null}
          {viewOnly ? (
            <Link
              href={href}
              aria-label={`Xem chi tiết khoản ${expense.title}`}
              className="flex min-h-11 items-center font-extrabold text-primary-text underline"
            >
              Xem chi tiết
            </Link>
          ) : null}
          {expense.canEdit ? (
            <Link
              href={href}
              aria-label={`Sửa khoản ${expense.title}`}
              className="flex min-h-11 items-center font-extrabold text-primary-text underline"
            >
              Sửa
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
