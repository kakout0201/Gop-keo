// Số tiền: số nguyên VND, không bao giờ là float (CLAUDE.md).

export function assertVnd(value: number, label = "số tiền"): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} phải là số nguyên VND`);
  }
}

const NBSP = " ";

// "870.000 ₫" — NBSP trước ₫ để số và ₫ không bị tách dòng. Không nhận số âm: giao diện ghi "nợ" thay cho dấu trừ.
export function formatVnd(value: number): string {
  assertVnd(value);
  if (value < 0) throw new RangeError("formatVnd không nhận số âm");
  const digits = String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${digits}${NBSP}₫`;
}
