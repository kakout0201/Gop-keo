import { formatVnd } from "@/lib/domain/money";
import { formatTime } from "@/lib/domain/text";
import { pinnedSummary } from "@/lib/view/sections/closing";
import type { TripView } from "@/lib/view/types";

// Ảnh tổng kết kèo (slice 09, PRD R14). Thuần: dữ liệu + bố cục; vẽ canvas ở components/SummaryImage.tsx.
// Cố ý KHÔNG có số tài khoản, link kèo hay slug: ảnh được gửi lan trong Zalo.

export type SummaryRow = {
  name: string;
  paid: string;
  result: string;
  tone: "receive" | "pay" | "even";
};
export type SummaryData = {
  title: string;
  when: string | null; // "Đã chốt: 14/12 · Homestay Biển Xanh"
  total: string; // "Tổng chi: 3.450.000 ₫ · 5 khoản"
  rows: SummaryRow[];
  progress: string; // "Đã trả 2/4 lần chuyển"
  madeAt: string; // "Lập lúc 21:12 19/12 · Góp Kèo"
};

export function summaryData(view: TripView, nowIso: string): SummaryData {
  const pinned = pinnedSummary(view);
  const paid = new Map<string, number>();
  for (const e of view.expenses) paid.set(e.payerId, (paid.get(e.payerId) ?? 0) + e.amountVnd);
  const balance = new Map(view.balances.map((b) => [b.memberId, b.balanceVnd]));
  const rows = view.members.map((m): SummaryRow => {
    const b = balance.get(m.id) ?? 0;
    return {
      name: m.name,
      paid: `Đã chi ${formatVnd(paid.get(m.id) ?? 0)}`,
      result: b > 0 ? `Nhận ${formatVnd(b)}` : b < 0 ? `Trả ${formatVnd(-b)}` : "Không nợ ai",
      tone: b > 0 ? "receive" : b < 0 ? "pay" : "even",
    };
  });
  const p = view.progress;
  return {
    title: view.trip.title,
    when: pinned
      ? `Đã chốt: ${[pinned.dateLabel, pinned.place?.name].filter(Boolean).join(" · ")}`
      : null,
    total: `Tổng chi: ${formatVnd(view.totals.expenseSumVnd)} · ${view.totals.expenseCount} khoản`,
    rows,
    progress:
      p.totalLines === 0
        ? "Không ai phải chuyển cho ai"
        : `Đã trả ${p.doneLines}/${p.totalLines} lần chuyển`,
    madeAt: `Lập lúc ${formatTime(nowIso)} · Góp Kèo`,
  };
}

// Bố cục dọc cho ảnh rộng WIDTH px (vẽ ở tỉ lệ 2x cho nét). y là đường chân chữ.
export const SUMMARY_WIDTH = 720;
export const PAD = 40;
const ROW_H = 84;
const MIN_HEIGHT = (SUMMARY_WIDTH * 4) / 3; // luôn là ảnh dọc, kể cả nhóm 2 người

export type SummaryLayout = {
  height: number;
  titleY: number;
  whenY: number | null;
  totalY: number;
  rowsTop: number;
  rowH: number;
  progressY: number;
  madeAtY: number;
};

export function summaryLayout(data: SummaryData): SummaryLayout {
  let y = PAD + 44;
  const titleY = y;
  const whenY = data.when ? (y += 44) : null;
  const totalY = (y += 48);
  const rowsTop = y + 32;
  y = rowsTop + data.rows.length * ROW_H;
  const progressY = (y += 52);
  const height = Math.max(y + 44 + PAD, MIN_HEIGHT);
  const madeAtY = height - PAD; // dòng "Lập lúc…" luôn ở đáy ảnh
  return {
    height,
    titleY,
    whenY,
    totalY,
    rowsTop,
    rowH: ROW_H,
    progressY,
    madeAtY,
  };
}
