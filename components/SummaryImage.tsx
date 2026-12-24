"use client";

import { useRef, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { Chip } from "@/components/Chip";
import { drawMemory, drawSummary } from "@/components/draw-summary";
import { ShareImageButton, useCanShareImages, useIsIos } from "@/components/ShareImageButton";
import type { MemoryData, SummaryData } from "@/lib/view/summary-image";

const MODES = {
  summary: {
    chip: "Chốt sổ",
    alt: "Ảnh tổng kết kèo",
    fileName: "gopkeo-tong-ket.png",
    hint: "Có tên và số tiền từng người, chỉ nên gửi trong nhóm. Ảnh không có số tài khoản.",
  },
  memory: {
    chip: "Kỷ niệm",
    alt: "Ảnh kỷ niệm kèo",
    fileName: "gopkeo-ky-niem.png",
    hint: "Không có tiền riêng của ai hay số tài khoản, đăng Facebook, Zalo được. Xem lại tên kèo và tên chỗ trước khi đăng.",
  },
} as const;
type Mode = keyof typeof MODES;

// S8 "Ảnh tổng kết" (PRD R14): vẽ PNG dọc bằng canvas, hiện bằng <img> (chạm giữ để lưu trong Zalo) và nút "Lưu ảnh".
// Hai kiểu: "Chốt sổ" cho nhóm, "Kỷ niệm" để đăng công khai. Dữ liệu đã lọc ở server (summaryData, memoryData).
export function SummaryImage({ summary, memory }: { summary: SummaryData; memory: MemoryData }) {
  const [mode, setMode] = useState<Mode>("summary");
  const [drawn, setDrawn] = useState<{ mode: Mode; src: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const ios = useIsIos();
  const canShare = useCanShareImages();
  const drawId = useRef(0); // chỉ nhận kết quả của lần vẽ mới nhất

  async function show(next: Mode) {
    const id = ++drawId.current;
    setMode(next);
    setFailed(false);
    try {
      const src = await (next === "summary" ? drawSummary(summary) : drawMemory(memory));
      if (id === drawId.current) setDrawn({ mode: next, src });
    } catch {
      if (id === drawId.current) setFailed(true);
    }
  }

  const { alt, fileName, hint } = MODES[mode];
  // Đang vẽ kiểu mới: giữ ảnh cũ (mờ) cho khỏi giật, nhưng khóa nút để không lưu nhầm ảnh có số nợ khi muốn "Kỷ niệm".
  const src = !failed && drawn?.mode === mode ? drawn.src : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setDrawn(null);
          setOpen(true);
          show(mode);
        }}
        className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
      >
        Ảnh tổng kết
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} labelledBy="summary-image-title">
        <div className="flex flex-col gap-3">
          <h2 id="summary-image-title" className="text-heading font-extrabold">
            Ảnh tổng kết
          </h2>
          <div role="radiogroup" aria-label="Kiểu ảnh" className="flex gap-2">
            {(Object.keys(MODES) as Mode[]).map((m) => (
              <Chip
                key={m}
                type="radio"
                name="summary-mode"
                on={mode === m}
                onChange={() => show(m)}
              >
                {MODES[m].chip}
              </Chip>
            ))}
          </div>
          <p className="text-caption text-text-muted">
            {hint}{" "}
            {!ios
              ? "Chạm giữ vào ảnh để lưu, hoặc bấm Lưu ảnh."
              : canShare
                ? "Muốn lưu vào máy thì bấm Lưu / Gửi ảnh rồi chọn Lưu hình ảnh."
                : "Chạm giữ vào ảnh để lưu, hoặc chụp màn hình."}
          </p>
          {failed ? (
            <p role="alert">Không vẽ được ảnh. Đóng lại rồi thử lần nữa.</p>
          ) : drawn ? (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh data: URL vẽ tại máy
            <img
              src={drawn.src}
              alt={src ? `${alt} ${(mode === "memory" ? memory : summary).title}` : "Đang vẽ ảnh…"}
              className={`h-[50vh] w-full rounded-card border border-border object-contain ${src ? "" : "pointer-events-none opacity-40"}`}
            />
          ) : (
            <p role="status" className="h-[50vh]">
              Đang vẽ ảnh…
            </p>
          )}
          {src ? (
            <div className="flex gap-2">
              {ios ? null : (
                <a href={src} download={fileName} className={saveClass}>
                  Lưu ảnh
                </a>
              )}
              <ShareImageButton
                getImage={async () => pngBlob(src)}
                fileName={fileName}
                className="flex h-12 flex-1 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
              />
            </div>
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
  "flex min-h-12 flex-1 items-center justify-center rounded-full bg-primary font-extrabold text-on-primary";
