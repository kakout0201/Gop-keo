import { formatVnd } from "@/lib/domain/money";
import { formatTime } from "@/lib/domain/text";
import type { MyBreakdown, TransferLine } from "@/lib/domain/types";
import type { RecentWarning } from "@/lib/domain/warnings";

// Câu chữ của màn trả tiền S10 (thuần, để test). Màn tiền không dùng "nè/nha".

// "21:40" (giờ Việt Nam).
export const clockTime = (iso: string) => formatTime(iso).split(" ")[0];

// R12.2 (AC-23.4, AC-23.6).
export function accountWarningText(name: string, warning: RecentWarning): string | null {
  if (!warning) return null;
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

// US-22 (AC-22.2, AC-22.3).
export function breakdownTexts(
  breakdown: MyBreakdown,
  myPayLines: readonly TransferLine[],
  nameOf: (id: string) => string,
) {
  const items = breakdown.items.map(
    (i) =>
      `${i.title} ${formatVnd(i.amountVnd)} · ${nameOf(i.payerId)} trả · ${
        i.myShareVnd > 0 ? `phần bạn ${formatVnd(i.myShareVnd)}` : "không tính bạn"
      }`,
  );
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
        : "bạn không nợ ai";
  const totalLine = `Tổng phần của bạn ${formatVnd(breakdown.totalShareVnd)} − bạn đã trả ${formatVnd(
    breakdown.totalPaidVnd,
  )} = ${result}`;
  const transferLines = myPayLines
    .filter((l) => l.kind === "pay")
    .map((l) => `Chuyển cho ${nameOf(l.toId)} ${formatVnd(l.planVnd)}`);
  return { items, paidLine, totalLine, transferLines };
}
