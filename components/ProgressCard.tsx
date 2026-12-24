import { formatVnd } from "@/lib/domain/money";
import type { Progress } from "@/lib/domain/types";

// "Cả nhóm đã trả · Xong 2/6 lần chuyển · 1.620.000 / 3.510.000 ₫" (US-17, PRD R7) ở S6 và S11.
export function ProgressCard({ progress }: { progress: Progress }) {
  const percent = Math.round((progress.paidVnd / Math.max(progress.totalVnd, 1)) * 100);
  return (
    <section
      aria-label="Cả nhóm đã trả"
      className="flex flex-col gap-2 rounded-card border border-border bg-surface px-4 py-3"
    >
      <p className="flex items-center justify-between gap-3">
        <span className="font-extrabold">Cả nhóm đã trả</span>
        <span className="text-caption text-text-muted">
          {progress.paidVnd === 0
            ? "Chưa ai trả"
            : `Xong ${progress.doneLines}/${progress.totalLines} lần chuyển`}
        </span>
      </p>
      <div
        role="progressbar"
        aria-label="Tiến độ trả tiền"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2.5 overflow-hidden rounded-full bg-primary-soft"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-caption text-text-muted tabular-nums">
        {formatVnd(progress.paidVnd).replace(/\u00a0₫$/, "")} /{" "}
        <span className="whitespace-nowrap">{formatVnd(progress.totalVnd)}</span>
      </p>
    </section>
  );
}
