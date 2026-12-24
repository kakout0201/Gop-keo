import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/domain/categories";
import { formatVnd } from "@/lib/domain/money";
import { maskMoney } from "@/lib/view/og-text";
import { pinnedSummary } from "@/lib/view/sections/closing";
import type { TripView } from "@/lib/view/types";

// Ảnh tổng kết kèo (PRD R14): "Chốt sổ" (summaryData) và "Kỷ niệm" (memoryData). Thuần: dữ liệu + bố cục; vẽ canvas ở
// components/draw-summary.ts
// (dòng "Lập lúc…" tính lúc vẽ, ở máy).
// Cố ý KHÔNG có số tài khoản, link kèo hay slug: ảnh được gửi lan trong Zalo.

type SummaryRow = {
  name: string;
  paid: string;
  result: string;
  tone: "receive" | "pay" | "even";
};
export type CategorySlice = {
  key: Category | "other";
  label: string;
  amount: string;
  percent: string;
  share: number; // 0..1, để vẽ độ dài
};
export type SummaryData = {
  title: string;
  when: string | null; // "Đã chốt: 14/12 · Homestay Biển Xanh"
  total: string; // "Tổng chi: 3.450.000 ₫ · 5 khoản"
  average: string; // "Trung bình ~493.000 ₫/người"
  categories: CategorySlice[]; // rỗng khi chưa khoản nào có phân loại
  rows: SummaryRow[];
  progress: string; // "Đã trả 2/4 lần chuyển"
};

// Không làm đổi số tiền của ai: chỉ để đọc cho dễ, nên làm tròn tới đồng.
const averageText = (view: TripView) =>
  `Trung bình ~${formatVnd(Math.round(view.totals.expenseSumVnd / view.members.length))}/người`;

// Tỷ lệ theo phân loại (R16), thứ tự cố định; khoản chưa phân loại gộp vào "Khác".
function categorySlices(view: TripView): CategorySlice[] {
  if (!view.expenses.some((e) => e.category)) return [];
  const total = view.totals.expenseSumVnd;
  return [...CATEGORIES, "other" as const].flatMap((key) => {
    const sum = view.expenses
      .filter((e) => (e.category ?? "other") === key)
      .reduce((s, e) => s + e.amountVnd, 0);
    if (sum === 0) return [];
    const percent = Math.round((sum / total) * 100);
    return {
      key,
      label: key === "other" ? "Khác" : CATEGORY_LABEL[key],
      amount: formatVnd(sum),
      percent: percent === 0 ? "<1%" : `${percent}%`,
      share: sum / total,
    };
  });
}

// Ảnh "Kỷ niệm" để đăng công khai: KHÔNG tên thành viên, ai nợ ai, tiền từng người, số TK, link hay slug.
export type MemoryData = {
  title: string;
  when: string | null; // "T7–CN 14–15/12 · Homestay Biển Xanh"
  people: string; // "7 người bạn"
  total: string;
  average: string;
  count: string; // "5 khoản chi", hiện khi chưa khoản nào có phân loại
  categories: CategorySlice[];
};

export function memoryData(view: TripView): MemoryData {
  const pinned = pinnedSummary(view);
  return {
    // Người dùng có thể tự gõ số tiền hay số TK vào tên kèo, tên chỗ: che như thẻ xem trước (R15).
    title: maskMoney(view.trip.title),
    when: pinned
      ? [
          pinned.destination && maskMoney(pinned.destination),
          pinned.dateLabel,
          pinned.place && maskMoney(pinned.place.name),
        ]
          .filter(Boolean)
          .join(" · ")
      : null,
    people: `${view.members.length} người bạn`,
    total: formatVnd(view.totals.expenseSumVnd),
    average: averageText(view),
    count: `${view.totals.expenseCount} khoản chi`,
    categories: categorySlices(view),
  };
}

export function summaryData(view: TripView): SummaryData {
  const pinned = pinnedSummary(view);
  const paid = new Map<string, number>();
  for (const e of view.expenses) paid.set(e.payerId, (paid.get(e.payerId) ?? 0) + e.amountVnd);
  const balance = new Map(view.balances.map((b) => [b.memberId, b.balanceVnd]));
  const rows = view.members.map((m): SummaryRow => {
    const b = balance.get(m.id) ?? 0;
    return {
      name: m.name,
      paid: `Đã chi ${formatVnd(paid.get(m.id) ?? 0)}`,
      result: b > 0 ? `Nhận ${formatVnd(b)}` : b < 0 ? `Trả ${formatVnd(-b)}` : "Không cần trả",
      tone: b > 0 ? "receive" : b < 0 ? "pay" : "even",
    };
  });
  const p = view.progress;
  return {
    title: view.trip.title,
    when: pinned
      ? `Đã chốt: ${[pinned.destination, pinned.dateLabel, pinned.place?.name].filter(Boolean).join(" · ")}`
      : null,
    total: `Tổng chi: ${formatVnd(view.totals.expenseSumVnd)} · ${view.totals.expenseCount} khoản`,
    average: averageText(view),
    categories: categorySlices(view),
    rows,
    progress:
      p.totalLines === 0
        ? "Không ai phải chuyển cho ai"
        : `Đã trả ${p.doneLines}/${p.totalLines} lần chuyển`,
  };
}

// Bố cục dọc cho ảnh rộng WIDTH px (vẽ ở tỉ lệ 2x cho nét). y là đường chân chữ.
export const SUMMARY_WIDTH = 720;
export const PAD = 40;
const ROW_H = 84;
const LEGEND_COLUMNS = 3;
const LEGEND_ROW_H = 34;
const MIN_HEIGHT = (SUMMARY_WIDTH * 4) / 3; // luôn là ảnh dọc, kể cả nhóm 2 người

export type SummaryLayout = {
  height: number;
  titleY: number;
  whenY: number | null;
  totalY: number;
  averageY: number;
  barY: number | null; // cạnh trên của thanh tỷ lệ phân loại
  legendY: number;
  legendRowH: number;
  legendColumns: number;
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
  const averageY = (y += 38);
  const barY = data.categories.length ? y + 24 : null;
  const legendY = y + 24 + 24 + 34;
  if (barY !== null)
    y = legendY + (Math.ceil(data.categories.length / LEGEND_COLUMNS) - 1) * LEGEND_ROW_H;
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
    averageY,
    barY,
    legendY,
    legendRowH: LEGEND_ROW_H,
    legendColumns: LEGEND_COLUMNS,
    rowsTop,
    rowH: ROW_H,
    progressY,
    madeAtY,
  };
}

// Ảnh "Kỷ niệm": dải màu (nhãn, tên kèo 1–2 dòng, ngày · chỗ, số bạn), hai con số, biểu đồ thanh, chân ảnh.
export function memoryLayout(data: MemoryData, titleLines: number) {
  const titleLineH = 60;
  const labelY = PAD + 32;
  const titleY = labelY + 68;
  let y = titleY + (titleLines - 1) * titleLineH;
  const whenY = data.when ? (y += 50) : null;
  const peopleY = (y += 42);
  const bandH = y + 40;
  const totalLabelY = bandH + 60;
  const totalY = totalLabelY + 66;
  const averageY = totalY + 50;
  const chartY = averageY + 72;
  const chartRowH = 76;
  const chartEnd = chartY + Math.max(1, data.categories.length) * chartRowH;
  const height = Math.max(chartEnd + 40 + PAD, MIN_HEIGHT);
  return {
    height,
    bandH,
    labelY,
    titleY,
    titleLineH,
    whenY,
    peopleY,
    totalLabelY,
    totalY,
    averageY,
    chartY,
    chartRowH,
    footerY: height - PAD,
  };
}
