import { computeBalances } from "@/lib/domain/balances";
import { planTransfers } from "@/lib/domain/transfers";
import type { Expense, MemberId, Payment, TransferLine } from "@/lib/domain/types";
import type { TripBundle } from "@/lib/db/load-trip";

// Tiền của một kèo tính từ dữ liệu đã đọc (thuần): dùng chung cho TripView và markSent để cả hai
// thấy cùng một kế hoạch chuyển (PRD R5, kiến trúc D4).
export type TripMoney = {
  joinOrder: Map<MemberId, number>;
  expenses: Expense[];
  payments: Payment[];
  balances: Map<MemberId, number>;
  lines: TransferLine[];
};

export function tripMoney(bundle: TripBundle): TripMoney {
  const joinOrder = new Map(bundle.members.map((m) => [m.id, m.join_order]));
  const byOrder = (a: string, b: string) => joinOrder.get(a)! - joinOrder.get(b)!;
  const expenses: Expense[] = bundle.expenses.map((e) => ({
    id: e.id,
    title: e.title,
    amountVnd: Number(e.amount_vnd),
    payerId: e.payer_member_id,
    shares: bundle.shares
      .filter((s) => s.expense_id === e.id)
      .map((s) => ({ memberId: s.member_id, amountVnd: Number(s.amount_vnd) }))
      .sort((a, b) => byOrder(a.memberId, b.memberId)),
  }));
  const payments: Payment[] = bundle.payments.map((p) => ({
    id: p.id,
    fromId: p.from_member_id,
    toId: p.to_member_id,
    amountVnd: Number(p.amount_vnd),
    method: p.method,
    recordedById: p.recorded_by_member_id,
    createdAt: p.created_at,
    voidedAt: p.voided_at,
    voidedById: p.voided_by_member_id,
    voidReason: p.void_reason,
  }));
  const balances = computeBalances(expenses);
  for (const m of bundle.members) if (!balances.has(m.id)) balances.set(m.id, 0);
  const lines = planTransfers({ balances, payments, joinOrder });
  return { joinOrder, expenses, payments, balances, lines };
}
