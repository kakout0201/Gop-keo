// Kết quả mọi Server Action (04-contracts §1). Action không ném lỗi ra client.

export type ErrorCode =
  | "VALIDATION"
  | "TRIP_NOT_FOUND"
  | "NOT_MEMBER"
  | "FORBIDDEN"
  | "TRIP_CLOSED"
  | "NOT_CLOSED"
  | "NAME_TAKEN"
  | "NAME_IN_USE_ELSEWHERE"
  | "LIMIT_REACHED"
  | "STALE"
  | "NO_PAYOUT_ACCOUNT"
  | "NOTHING_TO_PAY"
  | "RATE_LIMITED"
  | "INTERNAL";

type ActionError = {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
};

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

// Câu mặc định hiện cho người dùng; action có thể truyền câu riêng (vd tên người, giờ).
const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION: "Thông tin chưa đúng, bạn kiểm tra lại nhé.",
  TRIP_NOT_FOUND: "Không tìm thấy kèo này. Kiểm tra lại link trong Zalo.",
  NOT_MEMBER: "Chọn tên của bạn trước nhé.",
  FORBIDDEN: "Bạn không làm được việc này.",
  TRIP_CLOSED: "Kèo đã chốt, không chọn được nữa.",
  NOT_CLOSED: "Kèo chưa chốt. Chốt kèo xong mới ghi chi tiêu được.",
  NAME_TAKEN: "Tên này đã có trong kèo.",
  NAME_IN_USE_ELSEWHERE: "Tên này đang được dùng trên một máy khác. Đây là bạn trên máy mới?",
  LIMIT_REACHED: "Đã đến giới hạn của kèo.",
  STALE: "Số liệu vừa thay đổi. Mình đã tải số mới.",
  NO_PAYOUT_ACCOUNT: "Nhập tài khoản trước để mọi người quét mã.",
  NOTHING_TO_PAY: "Dòng này đã trả xong.",
  RATE_LIMITED: "Bạn thao tác hơi nhanh, đợi chút nhé.",
  INTERNAL: "Có lỗi, bạn thử lại nhé.",
};

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

export function fail<T = never>(
  code: ErrorCode,
  message: string = DEFAULT_MESSAGES[code],
  details?: Record<string, unknown>,
): ActionResult<T> {
  return { ok: false, error: details ? { code, message, details } : { code, message } };
}
