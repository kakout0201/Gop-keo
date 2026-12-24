import { computeBalances } from "@/lib/domain/balances";
import { toCategory } from "@/lib/domain/categories";
import { buildChangesBanner, type ExpenseEvent, type ExpenseSnapshot } from "@/lib/domain/changes";
import { can } from "@/lib/domain/permissions";
import { planTransfers } from "@/lib/domain/transfers";
import type { Expense, Payment } from "@/lib/domain/types";
import type { EventRow, TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

// Slice 04 (PRD R3 R4 R9 R10): khoản chi, canEdit, totals, số dư, banner thay đổi, chấm đỏ tab Chi tiêu.
export function applyExpenses(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  const order = new Map(bundle.members.map((m) => [m.id, m.join_order]));
  const byOrder = (a: string, b: string) => order.get(a)! - order.get(b)!;
  const me = ctx.viewerMemberId;

  const expenses: Expense[] = bundle.expenses.map((e) => ({
    id: e.id,
    title: e.title,
    amountVnd: Number(e.amount_vnd),
    payerId: e.payer_member_id,
    shares: bundle.shares
      .filter((s) => s.expense_id === e.id)
      .map((s) => ({ memberId: s.member_id, amountVnd: Number(s.amount_vnd), fixed: s.fixed }))
      .sort((a, b) => byOrder(a.memberId, b.memberId)),
  }));

  view.expenses = bundle.expenses.map((row, i) => {
    const expense = expenses[i];
    const inSplit = new Set(expense.shares.map((s) => s.memberId));
    return {
      id: row.id,
      title: expense.title,
      amountVnd: expense.amountVnd,
      payerId: expense.payerId,
      category: toCategory(row.category),
      version: row.version,
      shares: expense.shares,
      excludedIds: bundle.members.filter((m) => !inSplit.has(m.id)).map((m) => m.id),
      edited: row.version > 1,
      canEdit: can("editExpense", {
        viewerId: me,
        creatorId: bundle.trip.creator_member_id,
        tripStatus: bundle.trip.status,
        expense: { createdById: row.created_by_member_id, payerId: row.payer_member_id },
      }),
      createdAt: row.created_at,
    };
  });

  view.totals = {
    expenseCount: expenses.length,
    expenseSumVnd: expenses.reduce((sum, e) => sum + e.amountVnd, 0),
  };

  const balances = computeBalances(expenses);
  for (const m of bundle.members) if (!balances.has(m.id)) balances.set(m.id, 0);
  view.balances = bundle.members.map((m) => ({ memberId: m.id, balanceVnd: balances.get(m.id)! }));

  if (!me || !view.me) return;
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
  const banner = buildChangesBanner({
    me,
    myBalanceNowVnd: balances.get(me) ?? 0,
    events: bundle.events.map(toExpenseEvent).filter((e) => e !== null),
    seenUpToId: Number(bundle.reads.find((r) => r.member_id === me)?.expense_events_seen_id ?? 0),
    lines: planTransfers({ balances, payments, joinOrder: order }),
    payments,
    joinOrder: order,
  });
  view.me.unseenChanges = banner;
  view.me.dots.chiTieu = banner !== null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function toSnapshot(v: unknown): ExpenseSnapshot | null {
  if (!isRecord(v)) return null;
  const { title, amountVnd, payerId, shares } = v;
  if (typeof title !== "string" || typeof amountVnd !== "number" || typeof payerId !== "string")
    return null;
  if (!Array.isArray(shares)) return null;
  const parsed = shares
    .filter(
      (s): s is { memberId: string; amountVnd: number; fixed?: unknown } =>
        isRecord(s) && typeof s.memberId === "string" && typeof s.amountVnd === "number",
    )
    .map((s) => ({ memberId: s.memberId, amountVnd: s.amountVnd, fixed: s.fixed === true }));
  return { title, amountVnd, payerId, shares: parsed, category: toCategory(v.category) };
}

// Một dòng trip_events expense_* → sự kiện có ảnh chụp trước/sau; payload lạ → null.
export function toExpenseEvent(e: EventRow): ExpenseEvent | null {
  if (
    e.kind !== "expense_created" &&
    e.kind !== "expense_updated" &&
    e.kind !== "expense_deleted"
  ) {
    return null;
  }
  if (!e.actor_member_id || !e.expense_id) return null;
  const before = toSnapshot(e.payload.before);
  const after = toSnapshot(e.payload.after);
  if (!before && !after) return null;
  return {
    id: Number(e.id),
    expenseId: e.expense_id,
    kind: e.kind,
    actorId: e.actor_member_id,
    at: e.created_at,
    before,
    after,
  };
}
