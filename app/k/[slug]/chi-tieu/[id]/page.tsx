import { notFound, redirect } from "next/navigation";
import { ExpenseForm } from "@/components/ExpenseForm";
import { ExpenseHistory } from "@/components/ExpenseHistory";
import { PushHeader } from "@/components/PushHeader";
import { loadExpenseEvents } from "@/lib/db/expense-events";
import { CATEGORY_LABEL } from "@/lib/domain/categories";
import { formatVnd } from "@/lib/domain/money";
import { Id } from "@/lib/schemas";
import { expenseLine } from "@/lib/view/expense-text";
import { getTripView } from "@/lib/view/get-trip-view";
import { toExpenseEvent } from "@/lib/view/sections/expenses";

// S7 Sửa khoản chi (US-11): người ghi / người trả / người tạo kèo sửa hoặc xóa (xác nhận); ai cũng xem được lịch sử.
export default async function EditExpensePage({ params }: PageProps<"/k/[slug]/chi-tieu/[id]">) {
  const { slug, id } = await params;
  if (!Id.safeParse(id).success) notFound();
  const [view, rows] = await Promise.all([getTripView(slug), loadExpenseEvents(slug, id)]);
  if (!view) notFound();
  const expense = view.expenses.find((e) => e.id === id);
  if (!expense) redirect(`/k/${slug}/chi-tieu`); // khoản vừa bị xóa, kèo vẫn còn
  const events = rows.map(toExpenseEvent).filter((e) => e !== null);

  const nameOf = (memberId: string) =>
    [...view.members, ...view.removedMembers].find((m) => m.id === memberId)?.name ?? "Ai đó";
  const viewerId = view.viewer.memberId;
  const editable = expense.canEdit && viewerId !== null;

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 py-4">
      <PushHeader
        backHref={`/k/${slug}/chi-tieu`}
        title={editable ? "Sửa khoản chi" : `Khoản ${expense.title}`}
        subtitle={view.trip.title}
      />
      {editable ? (
        <ExpenseForm
          key={expense.id} // form tự nạp số mới khi version tăng; key theo version sẽ xóa số đang gõ và câu báo STALE
          slug={slug}
          members={view.members}
          viewerId={viewerId}
          initial={{
            id: expense.id,
            title: expense.title,
            amountVnd: expense.amountVnd,
            payerId: expense.payerId,
            category: expense.category,
            splitMemberIds: expense.shares.map((s) => s.memberId),
            fixedShares: expense.shares
              .filter((s) => s.fixed)
              .map(({ memberId, amountVnd }) => ({ memberId, amountVnd })),
            version: expense.version,
          }}
        />
      ) : (
        <div className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
          <p className="flex justify-between gap-3">
            <span className="font-extrabold">{expense.title}</span>
            <span className="font-extrabold whitespace-nowrap tabular-nums">
              {formatVnd(expense.amountVnd)}
            </span>
          </p>
          <p className="text-caption text-text-muted">
            {expense.category ? `${CATEGORY_LABEL[expense.category]} · ` : ""}
            {expenseLine(expense, nameOf)}
          </p>
          <ul aria-label="Phần của từng người" className="border-t border-border pt-2">
            {expense.shares.map((s) => (
              <li key={s.memberId} className="flex justify-between gap-3 py-1">
                <span className="min-w-0">{nameOf(s.memberId)}</span>
                <span className="font-extrabold whitespace-nowrap tabular-nums">
                  {formatVnd(s.amountVnd)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-caption text-text-muted">
            Chỉ người ghi, người trả hoặc người tạo kèo mới sửa được khoản này.
          </p>
        </div>
      )}
      <ExpenseHistory events={events} nameOf={nameOf} />
    </main>
  );
}
