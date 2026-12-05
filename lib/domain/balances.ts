import { assertVnd } from "./money";
import type { Expense, MemberId } from "./types";

// Số dư (PRD R4) = tổng đã trả cho các khoản chi − tổng phần của người đó. Dương = nhận, âm = nợ.
// Chỉ đưa vào khoản chi chưa xóa. Tổng số dư luôn bằng 0.
export function computeBalances(expenses: readonly Expense[]): Map<MemberId, number> {
  const balances = new Map<MemberId, number>();
  const add = (id: MemberId, delta: number) => balances.set(id, (balances.get(id) ?? 0) + delta);
  for (const expense of expenses) {
    assertVnd(expense.amountVnd, `khoản ${expense.id}`);
    let sum = 0;
    for (const share of expense.shares) {
      assertVnd(share.amountVnd, `phần chia của khoản ${expense.id}`);
      sum += share.amountVnd;
      add(share.memberId, -share.amountVnd);
    }
    if (sum !== expense.amountVnd) {
      throw new RangeError(`Khoản ${expense.id}: tổng phần chia khác số tiền`);
    }
    add(expense.payerId, expense.amountVnd);
  }
  return balances;
}
