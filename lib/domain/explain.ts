import type { Expense, MemberId, MyBreakdown, Payment } from "./types";

// Phần của tôi theo từng khoản chi, để giải thích gộp nợ ở S10 (US-22). Chưa gồm các dòng chuyển (lines).
export function explainMyShare(
  memberId: MemberId,
  expenses: readonly Expense[],
  payments: readonly Payment[],
): MyBreakdown {
  const items = expenses.map((expense) => ({
    expenseId: expense.id,
    title: expense.title,
    amountVnd: expense.amountVnd,
    payerId: expense.payerId,
    myShareVnd: expense.shares.find((s) => s.memberId === memberId)?.amountVnd ?? 0,
    iPaidVnd: expense.payerId === memberId ? expense.amountVnd : 0,
  }));
  const totalShareVnd = items.reduce((sum, item) => sum + item.myShareVnd, 0);
  const totalPaidVnd = items.reduce((sum, item) => sum + item.iPaidVnd, 0);
  let netTransferredVnd = 0;
  for (const p of payments) {
    if (p.voidedAt) continue;
    if (p.fromId === memberId) netTransferredVnd += p.amountVnd;
    if (p.toId === memberId) netTransferredVnd -= p.amountVnd;
  }
  return {
    items,
    totalShareVnd,
    totalPaidVnd,
    balanceVnd: totalPaidVnd - totalShareVnd,
    netTransferredVnd,
  };
}
