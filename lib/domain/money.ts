// Số tiền: số nguyên VND, không bao giờ là float (CLAUDE.md).

export function assertVnd(value: number, label = "số tiền"): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} phải là số nguyên VND`);
  }
}

const NBSP = " ";

// "600000" → "600.000" (chấm nghìn, không có ₫).
export const groupDigits = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// Gợi ý khi mới gõ 1–3 chữ số: thêm 3, 4, 5 số 0, chỉ giữ mức không quá trần ("15" → 15.000, 150.000, 1.500.000).
export function suggestAmounts(text: string, max: number): number[] {
  if (!/^\d{1,3}$/.test(text) || Number(text) === 0) return [];
  return [1_000, 10_000, 100_000].map((k) => Number(text) * k).filter((v) => v <= max);
}

// "870.000 ₫" — NBSP trước ₫ để số và ₫ không bị tách dòng. Không nhận số âm: giao diện ghi "nợ" thay cho dấu trừ.
export function formatVnd(value: number): string {
  assertVnd(value);
  if (value < 0) throw new RangeError("formatVnd không nhận số âm");
  return `${groupDigits(String(value))}${NBSP}₫`;
}
