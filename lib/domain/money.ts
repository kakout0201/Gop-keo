// Số tiền: số nguyên VND, không bao giờ là float (CLAUDE.md).

export function assertVnd(value: number, label = "số tiền"): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} phải là số nguyên VND`);
  }
}

const NBSP = " ";

// "600000" → "600.000" (chấm nghìn, không có ₫).
export const groupDigits = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// Ô tiền: "1.500.000", "1500000", cách gõ tắt "150k", "1tr5", "1,5tr", và chữ đọc giọng nói "2,8 triệu", "500 nghìn". Không hiểu (số lẻ, số âm, chữ lạ) → null, không
// tự bỏ ký tự: "2800k" từng bị lưu thành 2.800 ₫.
export function parseVndText(text: string): number | null {
  const t = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s/g, "")
    .replace(/^₫|(đồng|đ|₫)$/g, "");
  if (/^([1-9]\d{0,2}(\.\d{3})+|\d+)$/.test(t)) {
    const plain = Number(t.replace(/\./g, ""));
    return Number.isSafeInteger(plain) ? plain : null;
  }
  const m =
    /^([1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?(k|ngh[iì]n|ng[aà]n|tr|tri[eệ]u|củ)(\d{1,3})?$/.exec(
      t,
    );
  if (!m || (m[2] && m[4])) return null;
  // "5 triệu 50": người thì hiểu 5.050.000, người thì 5.500.000.
  if (m[4]?.length === 2 && !/^(k|tr)$/.test(m[3])) return null;
  const unit = /^(k|n)/.test(m[3]) ? 1_000 : 1_000_000;
  const thousandths = Number((m[2] ?? m[4] ?? "").padEnd(3, "0"));
  const value = Number(m[1].replace(/\./g, "")) * unit + (thousandths * unit) / 1_000;
  return Number.isSafeInteger(value) ? value : null;
}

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
