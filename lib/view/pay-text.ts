import { formatVnd } from "@/lib/domain/money";
import { formatTime } from "@/lib/domain/text";
import type { MyBreakdown, TransferLine } from "@/lib/domain/types";
import type { RecentWarning } from "@/lib/domain/warnings";

// Câu chữ của màn trả tiền S10 (thuần, để test). Màn tiền không dùng "nè/nha".

// "21:40" (giờ Việt Nam).
export const clockTime = (iso: string) => formatTime(iso).split(" ")[0];

// Số còn lại của một người ở S8 (R4). Vừa cần trả vừa được hoàn thì là hai lần chuyển riêng với hai người: không bù trừ.
export function leftTexts(
  lines: readonly TransferLine[],
  id: string,
  balanceVnd: number,
): { label: string; vnd: number }[] {
  const sum = (side: "fromId" | "toId") =>
    lines.reduce((n, l) => n + (l[side] === id ? l.remainingVnd : 0), 0);
  const left = [
    { label: "cần trả", vnd: sum("fromId") },
    { label: "được nhận lại", vnd: sum("toId") },
  ].filter((t) => t.vnd > 0);
  return left.length ? left : [{ label: balanceVnd === 0 ? "không cần trả" : "đã xong", vnd: 0 }];
}

// R12.2 (AC-23.4, AC-23.6).
export function accountWarningText(name: string, warning: RecentWarning): string | null {
  if (!warning) return null;
  if (warning.reason === "name_reused")
    return `Tên ${name} từng bị xóa rồi thêm lại vào kèo, hãy hỏi lại ${name} trong Zalo trước khi chuyển.`;
  const at = formatTime(warning.at);
  return warning.reason === "changed"
    ? `${name} vừa đổi tài khoản nhận tiền lúc ${at}, hãy hỏi lại ${name} trong Zalo trước khi chuyển.`
    : `Tài khoản nhận tiền của ${name} vừa được nhập từ một máy mới lúc ${at}, hãy hỏi lại ${name} trong Zalo trước khi chuyển.`;
}

// US-21 (AC-21.2): người nhận báo chưa nhận được.
export function disputeText(name: string, line: TransferLine): string | null {
  if (!line.lastDispute || line.remainingVnd <= 0) return null;
  return `${name} báo chưa nhận được khoản bạn đánh dấu lúc ${clockTime(line.lastDispute.markedAt)}. Kiểm tra lại trong app ngân hàng rồi hỏi ${name} trong Zalo.`;
}

// US-22 (AC-22.2, AC-22.3, AC-22.4).
export function breakdownTexts(
  breakdown: MyBreakdown,
  myPayLines: readonly TransferLine[],
  nameOf: (id: string) => string,
  toMe: readonly TransferLine[] = [], // dòng người khác chuyển cho tôi, để giải thích số phải hoàn
) {
  const items = breakdown.items.map(
    (i) =>
      `${i.title} ${formatVnd(i.amountVnd)} · ${nameOf(i.payerId)} trả · ${
        i.myShareVnd > 0 ? `phần bạn ${formatVnd(i.myShareVnd)}` : "không tính bạn"
      }`,
  );
  // Số phải hoàn (planVnd) = người kia đã chuyển cho tôi − phần họ phải trả tôi (AC-22.5).
  const refundText = (l: TransferLine) => {
    const name = nameOf(l.toId);
    const owed = toMe.find((t) => t.kind === "pay" && t.fromId === l.toId)?.planVnd ?? 0;
    const whole = `${name} đã chuyển bạn ${formatVnd(owed + l.planVnd)} − phần ${name} phải trả bạn ${formatVnd(owed)} = bạn hoàn lại ${name} ${formatVnd(l.planVnd)}`;
    if (l.paidVnd === 0) return whole;
    return l.remainingVnd === 0
      ? `${whole} · đã hoàn đủ`
      : `${whole} · đã hoàn ${formatVnd(l.paidVnd)}, còn ${formatVnd(l.remainingVnd)}`;
  };
  const paid = breakdown.items.filter((i) => i.iPaidVnd > 0);
  const paidLine = paid.length
    ? `Bạn đã trả: ${paid.map((i) => `${i.title} ${formatVnd(i.iPaidVnd)}`).join(", ")}`
    : null;
  const balance = breakdown.balanceVnd;
  const result =
    balance < 0
      ? `bạn cần chuyển ${formatVnd(-balance)}`
      : balance > 0
        ? `bạn được nhận ${formatVnd(balance)}`
        : myPayLines.some((l) => l.kind === "refund")
          ? "phần chi tiêu của bạn đã đủ"
          : "bạn không cần trả ai";
  const totalLine = !breakdown.items.length
    ? "Các khoản chi đã xóa hết nên không ai phải trả phần nào nữa."
    : `Tổng phần của bạn ${formatVnd(breakdown.totalShareVnd)} − bạn đã trả ${formatVnd(
        breakdown.totalPaidVnd,
      )} = ${result}`;
  const transferLines = myPayLines.map((l) => {
    if (l.kind === "refund") return refundText(l);
    const whole = `Chuyển cho ${nameOf(l.toId)} ${formatVnd(l.planVnd)}`;
    // Người nhận từng chuyển ngược lại cho mình thì còn phải chuyển nhiều hơn phần chia.
    if (l.remainingVnd > l.planVnd)
      return `${whole} + ${nameOf(l.toId)} đã chuyển bạn ${formatVnd(l.remainingVnd - l.planVnd)} = còn ${formatVnd(l.remainingVnd)}`;
    if (l.paidVnd === 0) return whole;
    return l.remainingVnd === 0
      ? `${whole} · đã chuyển đủ`
      : `${whole} − đã chuyển ${formatVnd(l.paidVnd)} = còn ${formatVnd(l.remainingVnd)}`;
  });
  return { items, paidLine, totalLine, transferLines };
}
