import { formatVnd } from "./money";
import type { MemberId } from "./types";

// Chữ cho từng dòng hoạt động (trip_events). Payload không bao giờ có số TK, tên chủ TK, IP, token.

export type ActivityEvent =
  | { kind: "trip_created" | "trip_updated" | "trip_closed" | "trip_reopened"; actorId: MemberId }
  | {
      kind: "trip_pin_updated";
      actorId: MemberId;
      payload: { note: boolean; album: boolean; plan?: boolean };
    }
  | { kind: "member_joined" | "member_new_device"; actorId: MemberId }
  | {
      kind: "expense_created" | "expense_updated" | "expense_deleted";
      actorId: MemberId;
      payload: { title: string; amountVnd: number; beforeVnd?: number };
    }
  | {
      kind: "payment_recorded" | "payment_voided" | "payment_disputed";
      actorId: MemberId;
      payload: { fromId: MemberId; toId: MemberId; amountVnd: number; method: "sent" | "received" };
    }
  | { kind: "account_saved"; actorId: MemberId; payload: { bankName: string } }
  | { kind: "account_deleted"; actorId: MemberId }
  | { kind: "member_renamed"; actorId: MemberId; payload: { from: string; to: string } }
  | { kind: "member_removed"; actorId: MemberId | null; payload: { name: string } }
  | { kind: "plan_item_deleted"; actorId: MemberId; payload: { title: string } };

export function activityText(event: ActivityEvent, nameOf: (id: MemberId) => string): string {
  // Người đã bị xóa tên thì không còn để ghi "ai làm".
  if (event.kind === "member_removed")
    return event.actorId
      ? `${nameOf(event.actorId)} xóa tên ${event.payload.name} khỏi kèo`
      : `Tên ${event.payload.name} đã được xóa khỏi kèo`;
  const actor = nameOf(event.actorId);
  switch (event.kind) {
    case "trip_created":
      return `${actor} tạo kèo`;
    case "trip_updated":
      return `${actor} sửa kèo`;
    case "trip_closed":
      return `${actor} chốt kèo`;
    case "trip_reopened":
      return `${actor} mở lại để cả nhóm chọn ngày`;
    case "trip_pin_updated": {
      const { note, album, plan } = event.payload;
      const what = [
        note ? "ghi chú" : "",
        album ? "link album ảnh" : "",
        plan ? "link lịch trình tham khảo" : "",
      ].filter(Boolean);
      return `${actor} cập nhật ${what.join(" và ")}`;
    }
    case "member_joined":
      return `${actor} vào kèo`;
    case "member_new_device":
      return `${actor} vừa mở kèo trên một máy khác`;
    case "member_renamed":
      return `${event.payload.from} đổi tên thành ${event.payload.to}`;
    case "plan_item_deleted":
      return `${actor} xóa "${event.payload.title}" khỏi lịch trình`;
    case "expense_created":
      return `${actor} thêm khoản ${event.payload.title} ${formatVnd(event.payload.amountVnd)}`;
    case "expense_updated":
      return event.payload.beforeVnd !== undefined &&
        event.payload.beforeVnd !== event.payload.amountVnd
        ? `${actor} sửa khoản ${event.payload.title}: ${formatVnd(event.payload.beforeVnd)} → ${formatVnd(event.payload.amountVnd)}`
        : `${actor} sửa khoản ${event.payload.title}`;
    case "expense_deleted":
      return `${actor} đã xóa khoản ${event.payload.title}`;
    case "payment_recorded": {
      const { fromId, toId, amountVnd, method } = event.payload;
      return method === "received"
        ? `${nameOf(toId)} đánh dấu đã nhận ${formatVnd(amountVnd)} từ ${nameOf(fromId)}`
        : `${nameOf(fromId)} đánh dấu đã chuyển ${formatVnd(amountVnd)} cho ${nameOf(toId)}`;
    }
    case "payment_voided": {
      const { fromId, toId, amountVnd } = event.payload;
      return `${actor} hoàn tác lần chuyển ${formatVnd(amountVnd)} từ ${nameOf(fromId)} cho ${nameOf(toId)}`;
    }
    case "payment_disputed": {
      const { fromId, amountVnd } = event.payload;
      return `${actor} báo chưa nhận được ${formatVnd(amountVnd)} từ ${nameOf(fromId)}`;
    }
    case "account_saved":
      return `${actor} vừa lưu tài khoản nhận tiền (${event.payload.bankName})`;
    case "account_deleted":
      return `${actor} vừa xóa tài khoản nhận tiền`;
  }
}
