import { formatTime } from "@/lib/domain/text";
import {
  memoryLayout,
  PAD,
  SUMMARY_WIDTH,
  summaryLayout,
  type CategorySlice,
  type MemoryData,
  type SummaryData,
} from "@/lib/view/summary-image";

// Vẽ hai kiểu ảnh tổng kết (PRD R14) bằng canvas ngay trên máy. Dữ liệu và bố cục ở lib/view/summary-image.ts.
const PAPER = "#fffaf3";
const INK = "#2a1d14";
const MUTED = "#6b5546";
const PRIMARY = "#c2410c";
const TONE = { receive: "#1f7a4d", pay: "#b4441f", even: MUTED };
// Đã kiểm độ tách màu, kể cả với người mù màu. Màu vàng nhạt so với nền nên mỗi màu luôn có chữ đi kèm.
const CATEGORY_COLOR = {
  food: PRIMARY,
  stay: "#d9920a",
  transport: "#8a3b6b",
  fun: "#5f8a3a",
  other: "#a8998c",
};
const INNER = SUMMARY_WIDTH - PAD * 2;

type Pen = {
  ctx: CanvasRenderingContext2D;
  text: (s: string, x: number, y: number, font: string, color: string, max?: number) => void;
};

async function fontFamily(): Promise<string> {
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  // fonts.ready không tải độ đậm trang chưa dùng: tải đủ các độ đậm canvas vẽ. allSettled: font dự phòng của next/font
  // là local(Arial), máy không có Arial (Android, Linux) thì load() bị từ chối dù Nunito đã tải xong.
  await Promise.allSettled(
    ["600", "700", "800"].map((w) => document.fonts.load(`${w} 28px ${family}`)),
  );
  return family;
}

// Canvas nét gấp đôi, nền giấy. Đổi kích thước canvas xóa mọi thiết lập của ctx nên đo chữ phải làm trước, ở canvas khác.
function paper(height: number, family: string): Pen & { done: () => string } {
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = SUMMARY_WIDTH * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, SUMMARY_WIDTH, height);
  return {
    ctx,
    text: (s, x, y, font, color, max = INNER) => {
      ctx.font = `${font} ${family}`;
      ctx.fillStyle = color;
      ctx.fillText(fit(ctx, s, max), x, y);
    },
    done: () => canvas.toDataURL("image/png"),
  };
}

export async function drawSummary(data: SummaryData): Promise<string> {
  const l = summaryLayout(data);
  const { ctx, text, done } = paper(l.height, await fontFamily());
  text(data.title, PAD, l.titleY, "800 40px", INK);
  if (data.when && l.whenY) text(data.when, PAD, l.whenY, "700 26px", MUTED);
  text(data.total, PAD, l.totalY, "800 30px", INK);
  text(data.average, PAD, l.averageY, "700 24px", MUTED);
  if (l.barY !== null) {
    drawShareBar(ctx, data.categories, l.barY);
    data.categories.forEach((c, i) => {
      const x = PAD + (i % l.legendColumns) * (INNER / l.legendColumns);
      const y = l.legendY + Math.floor(i / l.legendColumns) * l.legendRowH;
      ctx.fillStyle = CATEGORY_COLOR[c.key];
      ctx.beginPath();
      ctx.roundRect(x, y - 15, 16, 16, 4);
      ctx.fill();
      text(`${c.label} ${c.percent}`, x + 26, y, "700 22px", INK, INNER / l.legendColumns - 34);
    });
  }

  data.rows.forEach((r, i) => {
    const top = l.rowsTop + i * l.rowH;
    ctx.fillStyle = i % 2 ? PAPER : "#f6ecdf";
    ctx.fillRect(PAD - 12, top, INNER + 24, l.rowH);
    ctx.textAlign = "left";
    text(r.name, PAD, top + 36, "800 28px", INK, INNER * 0.5);
    text(r.paid, PAD, top + 68, "600 22px", MUTED, INNER * 0.5);
    ctx.textAlign = "right";
    text(r.result, PAD + INNER, top + 52, "800 28px", TONE[r.tone], INNER * 0.5 - 12);
  });

  ctx.textAlign = "left";
  text(data.progress, PAD, l.progressY, "700 26px", INK);
  const madeAt = `Lập lúc ${formatTime(new Date().toISOString())} · Góp Kèo`;
  text(madeAt, PAD, l.madeAtY, "600 20px", MUTED);
  return done();
}

export async function drawMemory(data: MemoryData): Promise<string> {
  const family = await fontFamily();
  const titleFont = "800 52px";
  const ruler = document.createElement("canvas").getContext("2d")!;
  ruler.font = `${titleFont} ${family}`;
  const title = wrap(ruler, data.title, INNER, 2);
  const l = memoryLayout(data, title.length);
  const { ctx, text, done } = paper(l.height, family);

  ctx.fillStyle = PRIMARY;
  ctx.fillRect(0, 0, SUMMARY_WIDTH, l.bandH);
  text("TỔNG KẾT CHUYẾN ĐI", PAD, l.labelY, "800 22px", "#fde7d8");
  title.forEach((line, i) => text(line, PAD, l.titleY + i * l.titleLineH, titleFont, "#ffffff"));
  if (data.when && l.whenY) text(data.when, PAD, l.whenY, "700 26px", "#ffffff");
  text(data.people, PAD, l.peopleY, "700 26px", "#ffffff");

  text("Tổng chi cả nhóm", PAD, l.totalLabelY, "700 24px", MUTED);
  text(data.total, PAD, l.totalY, "800 60px", INK);
  text(data.average, PAD, l.averageY, "800 30px", INK);

  if (data.categories.length === 0) text(data.count, PAD, l.chartY, "800 30px", INK);
  data.categories.forEach((c, i) => {
    const y = l.chartY + i * l.chartRowH;
    text(c.label, PAD, y, "800 26px", INK, INNER * 0.4);
    ctx.textAlign = "right";
    text(`${c.amount} · ${c.percent}`, PAD + INNER, y, "700 24px", INK, INNER * 0.58);
    ctx.textAlign = "left";
    ctx.fillStyle = "#f3e4d3";
    ctx.beginPath();
    ctx.roundRect(PAD, y + 14, INNER, 16, 4);
    ctx.fill();
    ctx.fillStyle = CATEGORY_COLOR[c.key];
    ctx.beginPath();
    ctx.roundRect(PAD, y + 14, Math.max(6, INNER * c.share), 16, 4);
    ctx.fill();
  });
  text("Lập bằng Góp Kèo", PAD, l.footerY, "700 22px", MUTED);
  return done();
}

// Một thanh chia theo tỷ lệ; các đoạn cách nhau 2px. Đoạn rất nhỏ vẫn hiện ít nhất 4px.
function drawShareBar(ctx: CanvasRenderingContext2D, slices: CategorySlice[], y: number) {
  const room = INNER - 2 * (slices.length - 1) - 4 * slices.length;
  let x = PAD;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(PAD, y, INNER, 24, 4);
  ctx.clip();
  for (const c of slices) {
    const w = 4 + room * c.share;
    ctx.fillStyle = CATEGORY_COLOR[c.key];
    ctx.fillRect(x, y, w, 24);
    x += w + 2;
  }
  ctx.restore();
}

// Ngắt dòng theo từ, tối đa limit dòng; dòng cuối còn dài thì text() cắt "…".
function wrap(ctx: CanvasRenderingContext2D, s: string, max: number, limit: number): string[] {
  const lines = [""];
  for (const word of s.split(" ")) {
    const last = lines[lines.length - 1];
    const next = last ? `${last} ${word}` : word;
    if (!last || lines.length === limit || ctx.measureText(next).width <= max)
      lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

// Cắt chữ dài cho vừa max px, thêm "…".
function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  const chars = Array.from(s); // theo ký tự, không cắt đôi emoji
  while (chars.length > 1 && ctx.measureText(`${chars.join("")}…`).width > max) chars.pop();
  return `${chars.join("")}…`;
}
