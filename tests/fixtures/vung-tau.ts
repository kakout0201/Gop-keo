import type { Expense, Member, MemberId, Payment } from "@/lib/domain/types";

// Dữ liệu mẫu chung (05-test-plan §7). Tên và số TK là giả.
export const MEMBERS: Member[] = [
  { id: "hung", name: "Hùng", joinOrder: 1 },
  { id: "linh", name: "Linh", joinOrder: 2 },
  { id: "tuan", name: "Tuấn", joinOrder: 3 },
  { id: "mai", name: "Mai", joinOrder: 4 },
  { id: "thao", name: "Thảo", joinOrder: 5 },
  { id: "nam", name: "Nam", joinOrder: 6 },
  { id: "khoa", name: "Khoa", joinOrder: 7 },
];

export const JOIN_ORDER: ReadonlyMap<MemberId, number> = new Map(
  MEMBERS.map((m) => [m.id, m.joinOrder]),
);

export const ALL = MEMBERS.map((m) => m.id);
export const BIA_5 = ["hung", "linh", "tuan", "nam", "khoa"];
export const BIA_6 = ["hung", "linh", "tuan", "mai", "nam", "khoa"];

const each = (ids: string[], amount: number) =>
  ids.map((memberId) => ({ memberId, amountVnd: amount }));

export const HOMESTAY: Expense = {
  id: "homestay",
  title: "Homestay",
  amountVnd: 2_800_000,
  payerId: "hung",
  shares: each(ALL, 400_000),
};
export const HAI_SAN: Expense = {
  id: "haisan",
  title: "Hải sản tối",
  amountVnd: 2_450_000,
  payerId: "linh",
  shares: each(ALL, 350_000),
};
export const BIA: Expense = {
  id: "bia",
  title: "Bia",
  amountVnd: 600_000,
  payerId: "tuan",
  shares: each(BIA_5, 120_000),
};
export const BIA_CHIA_6: Expense = { ...BIA, shares: each(BIA_6, 100_000) };

export const EXPENSES: Expense[] = [HOMESTAY, HAI_SAN, BIA];

export const ACCOUNT_HUNG = {
  bin: "970422", // MB Bank
  accountNumber: "000011112222",
  accountName: "NGUYEN VAN HUNG",
};

let seq = 0;
export function pay(
  fromId: MemberId,
  toId: MemberId,
  amountVnd: number,
  extra: Partial<Payment> = {},
): Payment {
  seq += 1;
  return {
    id: `p${seq}`,
    fromId,
    toId,
    amountVnd,
    method: "sent",
    recordedById: fromId,
    createdAt: `2026-11-23T14:${String(seq % 60).padStart(2, "0")}:00.000Z`,
    ...extra,
  };
}
