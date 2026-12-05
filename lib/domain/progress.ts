import type { Progress, TransferLine } from "./types";

// Tiến độ cả nhóm (PRD R7): "Cả nhóm đã trả a/b lần chuyển · x / y ₫". Tính cả dòng hoàn lại.
export function progress(lines: readonly TransferLine[]): Progress {
  let doneLines = 0;
  let paidVnd = 0;
  let totalVnd = 0;
  for (const line of lines) {
    if (line.remainingVnd === 0) doneLines += 1;
    totalVnd += line.planVnd;
    paidVnd += Math.min(line.paidVnd, line.planVnd);
  }
  return { doneLines, totalLines: lines.length, paidVnd, totalVnd };
}
