// Kiểu dùng chung của lõi tính tiền (04-contracts §2, §4). Mọi số tiền là số nguyên VND.

export type MemberId = string;

export type Member = {
  id: MemberId;
  name: string;
  joinOrder: number; // 1 = người tạo kèo
};

export type Share = { memberId: MemberId; amountVnd: number; fixed?: boolean }; // fixed: số riêng (R3a)

export type Expense = {
  id: string;
  title: string;
  amountVnd: number;
  payerId: MemberId;
  shares: Share[];
};

export type VoidReason = "undo" | "disputed";

export type Payment = {
  id: string;
  fromId: MemberId;
  toId: MemberId;
  amountVnd: number;
  method: "sent" | "received";
  recordedById: MemberId;
  createdAt: string; // ISO
  voidedAt?: string | null;
  voidedById?: MemberId | null;
  voidReason?: VoidReason | null;
};

export type TransferLine = {
  fromId: MemberId; // người phải chuyển
  toId: MemberId; // người nhận
  kind: "pay" | "refund"; // refund: hoàn lại sau khi sửa chi tiêu (PRD R5 bước 4)
  planVnd: number; // pay: L[d→c]; refund: số đã chuyển thừa cần hoàn (PRD R7 tính cả dòng hoàn lại)
  paidVnd: number; // phần của dòng đã chuyển (0..planVnd)
  remainingVnd: number; // > 0: còn phải chuyển; 0: xong
  lastPayment?: {
    id: string;
    at: string;
    method: "sent" | "received";
    recordedById: MemberId;
    amountVnd: number; // số của riêng lần này (hộp "Chưa nhận được" nói đúng số bị hủy)
  };
  lastDispute?: { at: string; amountVnd: number; markedAt: string };
};

export type Progress = {
  doneLines: number;
  totalLines: number;
  paidVnd: number;
  totalVnd: number;
};

export type MyBreakdown = {
  items: {
    expenseId: string;
    title: string;
    amountVnd: number;
    payerId: MemberId;
    myShareVnd: number;
    iPaidVnd: number;
  }[];
  totalShareVnd: number;
  totalPaidVnd: number;
  balanceVnd: number; // totalPaidVnd − totalShareVnd
  netTransferredVnd: number; // đã chuyển đi − đã nhận về (lần chuyển chưa hủy)
};
