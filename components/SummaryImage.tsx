"use client";

import { useRef, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { ShareImageButton } from "@/components/ShareImageButton";
import { formatTime } from "@/lib/domain/text";
import { PAD, SUMMARY_WIDTH, summaryLayout, type SummaryData } from "@/lib/view/summary-image";

// S8 "Ảnh tổng kết" (slice 09, PRD R14): vẽ PNG dọc bằng canvas, hiện bằng <img> (chạm giữ để lưu trong Zalo)
// và nút "Lưu ảnh". Dữ liệu đã lọc ở server (summaryData): không số TK, không link.
export function SummaryImage({ data, fileName }: { data: SummaryData; fileName: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const drawId = useRef(0); // chỉ nhận kết quả của lần vẽ mới nhất

  async function show() {
    const id = ++drawId.current;
    setOpen(true);
    setSrc(null);
    setFailed(false);
    try {
      const url = await draw(data);
      if (id === drawId.current) setSrc(url);
    } catch {
      if (id === drawId.current) setFailed(true);
    }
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
          ) : failed ? (
            <p role="alert">Không vẽ được ảnh. Đóng lại rồi thử lần nữa.</p>
          ) : (
            <p role="status">Đang vẽ ảnh…</p>
          )}
          {src ? (
            <>
              <a href={src} download={fileName} className={saveClass}>
                Lưu ảnh
              </a>
              <ShareImageButton
                getImage={async () => pngBlob(src)}
                fileName={fileName}
                className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
              />
            </>
          ) : (
            <button type="button" disabled className={`${saveClass} opacity-50`}>
              Lưu ảnh
            </button>
          )}
        </div>
      </BottomSheet>
    </>
  );
}

// data: URL → Blob tại chỗ (CSP connect-src chặn fetch data:).
function pngBlob(dataUrl: string): Blob {
  const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: "image/png" });
}

const saveClass =
  "flex h-12 items-center justify-center rounded-full bg-primary font-extrabold text-on-primary";
const INK = "#2a1d14";
const MUTED = "#6b5546";
const TONE = { receive: "#1f7a4d", pay: "#b4441f", even: MUTED };

async function draw(data: SummaryData): Promise<string> {
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  // fonts.ready không tải độ đậm trang chưa dùng: tải đủ các độ đậm canvas vẽ. allSettled: font dự phòng của next/font
  // là local(Arial), máy không có Arial (Android, Linux) thì load() bị từ chối dù Nunito đã tải xong.
  await Promise.allSettled(
    ["600", "700", "800"].map((w) => document.fonts.load(`${w} 28px ${family}`)),
  );
  const madeAt = `Lập lúc ${formatTime(new Date().toISOString())} · Góp Kèo`;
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
  text(madeAt, PAD, l.madeAtY, "600 20px", MUTED, inner);
  return canvas.toDataURL("image/png");
}

// Cắt chữ dài cho vừa max px, thêm "…".
function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  const chars = Array.from(s); // theo ký tự, không cắt đôi emoji
  while (chars.length > 1 && ctx.measureText(`${chars.join("")}…`).width > max) chars.pop();
  return `${chars.join("")}…`;
}
