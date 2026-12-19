"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { PAD, SUMMARY_WIDTH, summaryLayout, type SummaryData } from "@/lib/view/summary-image";

// S8 "Ảnh tổng kết" (slice 09, PRD R14): vẽ PNG dọc bằng canvas, hiện bằng <img> (chạm giữ để lưu trong Zalo)
// và nút "Lưu ảnh". Dữ liệu đã lọc ở server (summaryData): không số TK, không link.
export function SummaryImage({ data, fileName }: { data: SummaryData; fileName: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function show() {
    setOpen(true);
    setSrc(await draw(data));
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
      >
        Ảnh tổng kết
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} labelledBy="summary-image-title">
        <div className="flex flex-col gap-3">
          <h2 id="summary-image-title" className="text-heading font-extrabold">
            Ảnh tổng kết
          </h2>
          <p className="text-caption text-text-muted">
            Chạm giữ vào ảnh để lưu, hoặc bấm Lưu ảnh rồi gửi vào nhóm Zalo. Ảnh không có số tài
            khoản.
          </p>
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh data: URL vẽ tại máy
            <img
              src={src}
              alt={`Ảnh tổng kết kèo ${data.title}`}
              className="max-h-[55vh] w-full rounded-card border border-border object-contain"
            />
          ) : (
            <p role="status">Đang vẽ ảnh…</p>
          )}
          <a
            href={src ?? undefined}
            download={fileName}
            aria-disabled={!src}
            className="flex h-12 items-center justify-center rounded-full bg-primary font-extrabold text-on-primary aria-disabled:opacity-50"
          >
            Lưu ảnh
          </a>
        </div>
      </BottomSheet>
    </>
  );
}

const INK = "#2a1d14";
const MUTED = "#6b5546";
const TONE = { receive: "#1f7a4d", pay: "#b4441f", even: MUTED };

async function draw(data: SummaryData): Promise<string> {
  await document.fonts.ready;
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const l = summaryLayout(data);
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = SUMMARY_WIDTH * scale;
  canvas.height = l.height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fffaf3";
  ctx.fillRect(0, 0, SUMMARY_WIDTH, l.height);
  const inner = SUMMARY_WIDTH - PAD * 2;
  const text = (s: string, x: number, y: number, font: string, color: string, max: number) => {
    ctx.font = `${font} ${family}`;
    ctx.fillStyle = color;
    ctx.fillText(fit(ctx, s, max), x, y);
  };

  ctx.textAlign = "left";
  text(data.title, PAD, l.titleY, "800 40px", INK, inner);
  if (data.when && l.whenY) text(data.when, PAD, l.whenY, "700 26px", MUTED, inner);
  text(data.total, PAD, l.totalY, "800 30px", INK, inner);

  data.rows.forEach((r, i) => {
    const top = l.rowsTop + i * l.rowH;
    ctx.fillStyle = i % 2 ? "#fffaf3" : "#f6ecdf";
    ctx.fillRect(PAD - 12, top, inner + 24, l.rowH);
    ctx.textAlign = "left";
    text(r.name, PAD, top + 36, "800 28px", INK, inner * 0.5);
    text(r.paid, PAD, top + 68, "600 22px", MUTED, inner * 0.5);
    ctx.textAlign = "right";
    text(r.result, PAD + inner, top + 52, "800 28px", TONE[r.tone], inner * 0.5 - 12);
  });

  ctx.textAlign = "left";
  text(data.progress, PAD, l.progressY, "700 26px", INK, inner);
  text(data.madeAt, PAD, l.madeAtY, "600 20px", MUTED, inner);
  return canvas.toDataURL("image/png");
}

// Cắt chữ dài cho vừa max px, thêm "…".
function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}
