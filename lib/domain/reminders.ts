import { formatVnd } from "./money";

// Tin soạn sẵn (PRD R11). Tin đòi tiền là màn tiền: không dùng "nè/nha".

export type DebtReminder = {
  tripTitle: string;
  senderName: string; // {tôi}: người được nhận tiền
  link: string; // link kèo, mở thẳng tab Trả tiền
  kind: "pay" | "refund"; // refund: "hoàn lại cho" thay cho "chuyển cho"
  style: "gentle" | "short";
  debtors: readonly { name: string; amountVnd: number }[];
};

const verb = (kind: DebtReminder["kind"]) => (kind === "refund" ? "hoàn lại cho" : "chuyển cho");

export function groupReminder(r: DebtReminder): string {
  if (r.debtors.length === 0) throw new RangeError("Cần ít nhất 1 người để nhắc");
  if (r.style === "gentle") {
    const owed = r.debtors.map((d) => `${d.name} còn ${formatVnd(d.amountVnd)}`).join(", ");
    return `Nhắc nhẹ kèo ${r.tripTitle}: ${owed}, ${verb(r.kind)} ${r.senderName} giúp mình nhé. Mở link để quét mã QR, số tiền đã điền sẵn: ${r.link}`;
  }
  const owed = r.debtors.map((d) => `${d.name} ${formatVnd(d.amountVnd)}`).join(", ");
  return `Kèo ${r.tripTitle}, còn chờ ${verb(r.kind)} ${r.senderName}: ${owed}. Mã QR có sẵn số tiền: ${r.link}`;
}

export function individualReminders(r: DebtReminder): { name: string; text: string }[] {
  return r.debtors.map((d) => ({
    name: d.name,
    text:
      r.style === "gentle"
        ? `${d.name} ơi, kèo ${r.tripTitle} bạn còn ${formatVnd(d.amountVnd)} ${verb(r.kind)} ${r.senderName} giúp mình nhé. Mở link để quét mã QR: ${r.link}`
        : `${d.name}: kèo ${r.tripTitle}, bạn còn ${formatVnd(d.amountVnd)} ${verb(r.kind)} ${r.senderName}. Mã QR có sẵn số tiền: ${r.link}`,
  }));
}

// S10: người được nhận tiền chưa nhập tài khoản nên chưa có mã QR; người trả nhắc họ.
export function accountReminder(
  toName: string,
  tripTitle: string,
  amountVnd: number,
  link: string,
): string {
  return `${toName} ơi, kèo ${tripTitle} mình cần chuyển cho bạn ${formatVnd(amountVnd)}. Bạn nhập tài khoản nhận tiền ở đây để mình quét mã QR nhé: ${link}`;
}

// Tên kèo đứng sau "rủ đi": "Đi Đà Lạt" → "Đà Lạt", để không thành "rủ đi Đi Đà Lạt" (AC-02.9).
export const afterDi = (tripTitle: string) =>
  tripTitle.replace(/^([^\p{L}\p{N}]*)đi\s+(?=\S)/iu, "$1").trimStart();

// Màn S2, S3 (không phải màn tiền): giọng bạn bè; mẫu "Lịch sự" không dùng "nè/nha".
export type InviteStyle = "fun" | "polite" | "short";
// Người mở link sẽ làm gì: chọn ngày, chọn nơi đi và ngày (US-33), hay chỉ vào xem vì đã chốt sẵn (US-36).
export type InviteKind = "dates" | "places" | "closed";
export const INVITE_TO: Record<InviteKind, string> = {
  dates: "chọn ngày",
  places: "chọn nơi đi và ngày",
  closed: "xem kèo",
};

export function inviteText(
  style: InviteStyle,
  senderName: string,
  tripTitle: string,
  link: string,
  kind: InviteKind,
): string {
  if (kind === "closed") {
    if (style === "polite")
      return `${senderName} mời cả nhóm vào kèo ${tripTitle}. Mở link để xem ngày đi và lịch trình, không cần đăng ký: ${link}`;
    if (style === "short") return `Kèo ${tripTitle}, xem ngày đi và lịch trình tại đây: ${link}`;
    return `${senderName} rủ đi ${afterDi(tripTitle)} nè! Chạm link xem ngày đi và lịch trình, không cần đăng ký: ${link}`;
  }
  const pick = INVITE_TO[kind];
  if (style === "polite")
    return `${senderName} mời cả nhóm ${pick} cho kèo ${tripTitle}. Mở link để chọn, không cần đăng ký: ${link}`;
  if (style === "short") return `Kèo ${tripTitle}, ${pick} bạn đi được tại đây: ${link}`;
  return `${senderName} rủ đi ${afterDi(tripTitle)} nè! Chạm link ${pick} bạn đi được, không cần đăng ký: ${link}`;
}

export function voteReminder(
  notVotedNames: readonly string[],
  tripTitle: string,
  link: string,
  kind: "dates" | "places",
): string {
  if (notVotedNames.length === 0) throw new RangeError("Cần ít nhất 1 người chưa chọn");
  const pick = INVITE_TO[kind];
  return `Còn ${notVotedNames.join(", ")} chưa ${pick} cho kèo ${tripTitle} nè! Chạm link ${pick} bạn đi được, 1 phút thôi: ${link}`;
}
