import type { MemberId } from "./types";

// Bảng quyền (PRD R9, R12). Hàm thuần; Server Action và hàm SQL đều kiểm lại.

export type PermissionAction =
  | "vote"
  | "editTrip"
  | "closeTrip"
  | "reopenVoting"
  | "createExpense"
  | "editExpense" // sửa hoặc xóa
  | "editOwnPayoutAccount" // nhập/xóa TK của chính mình (chưa tính thời gian chờ R12, xem canEditPayoutAccount)
  | "viewAccountNumbers"
  | "markSent"
  | "markReceived"
  | "voidPayment"
  | "disputePayment"
  | "remindDebt"
  | "remindVote";

export type PermissionContext = {
  viewerId: MemberId | null; // null = chưa chọn tên
  creatorId: MemberId;
  tripStatus: "voting" | "closed";
  expense?: { createdById: MemberId; payerId: MemberId };
  line?: { fromId: MemberId; toId: MemberId };
  payment?: {
    recordedById: MemberId;
    toId: MemberId;
    method: "sent" | "received";
    voided: boolean;
  };
};

export function can(action: PermissionAction, ctx: PermissionContext): boolean {
  const me = ctx.viewerId;
  if (me === null) return false;
  const isCreator = me === ctx.creatorId;
  switch (action) {
    case "vote":
      return ctx.tripStatus === "voting";
    case "editTrip":
    case "closeTrip":
      return isCreator && ctx.tripStatus === "voting";
    case "reopenVoting":
      return isCreator && ctx.tripStatus === "closed";
    case "createExpense":
    case "editOwnPayoutAccount":
    case "viewAccountNumbers":
    case "remindVote":
      return true;
    case "editExpense":
      return (
        !!ctx.expense && (isCreator || me === ctx.expense.createdById || me === ctx.expense.payerId)
      );
    case "markSent":
      return !!ctx.line && me === ctx.line.fromId;
    case "markReceived":
    case "remindDebt":
      return !!ctx.line && me === ctx.line.toId;
    case "voidPayment":
      return !!ctx.payment && !ctx.payment.voided && me === ctx.payment.recordedById;
    case "disputePayment":
      return (
        !!ctx.payment &&
        !ctx.payment.voided &&
        ctx.payment.method === "sent" &&
        me === ctx.payment.toId
      );
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

// R12: máy gắn vào tên có sẵn ('claimed') phải đợi 24 giờ mới lưu/xóa được TK; đúng 24 giờ là được.
export function canEditPayoutAccount(
  claim: { claimedVia: "created" | "claimed"; claimedAt: string },
  now: Date,
): { ok: true } | { ok: false; allowedAt: string } {
  if (claim.claimedVia === "created") return { ok: true };
  const allowedAtMs = Date.parse(claim.claimedAt) + DAY_MS;
  if (Number.isNaN(allowedAtMs)) throw new RangeError("Thời điểm gắn máy không hợp lệ");
  return now.getTime() >= allowedAtMs
    ? { ok: true }
    : { ok: false, allowedAt: new Date(allowedAtMs).toISOString() };
}
