import { assertVnd, formatVnd } from "./money";
import type { MemberId, Share } from "./types";

// Chia đều một khoản chi (PRD R3). `members` theo thứ tự vào kèo, không trùng.
//  1. Chia hết → mỗi người bằng nhau.
//  2. Không chia hết → làm tròn đến 1.000 ₫ (từ 500 làm tròn lên); người trả chịu phần chênh, người trả không
//     nằm trong danh sách thì người vào kèo sớm nhất trong danh sách chịu.
//  3. Làm tròn gần nhất làm phần chịu chênh bị âm → làm tròn xuống đến 1.000 ₫.
//  4. Mỗi phần dưới 1.000 ₫ → không làm tròn, chia đến từng đồng.
export type SplitResult = {
  shares: Share[];
  roundingNote: string | null; // câu ở S7 khi chia lẻ (E7)
};

export function splitEqual(
  amountVnd: number,
  members: readonly { id: MemberId; name: string }[],
  payerId: MemberId,
): SplitResult {
  assertVnd(amountVnd);
  if (amountVnd <= 0) throw new RangeError("Số tiền phải lớn hơn 0");
  const n = members.length;
  if (n === 0) throw new RangeError("Phải chia cho ít nhất 1 người");
  if (new Set(members.map((m) => m.id)).size !== n) throw new RangeError("Danh sách chia bị trùng");

  if (amountVnd % n === 0) {
    const each = amountVnd / n;
    return {
      shares: members.map((m) => ({ memberId: m.id, amountVnd: each })),
      roundingNote: null,
    };
  }

  const absorber = members.find((m) => m.id === payerId) ?? members[0];
  let base: number;
  let note: string;
  if (amountVnd < 1000 * n) {
    base = Math.floor(amountVnd / n);
    note = "Chia lẻ đến từng đồng";
  } else {
    // Làm tròn amount/n đến 1.000, nửa lên, chỉ bằng phép tính số nguyên.
    base = Math.floor((2 * amountVnd + 1000 * n) / (2000 * n)) * 1000;
    if (amountVnd - base * (n - 1) < 0) base = Math.floor(amountVnd / (1000 * n)) * 1000;
    note = `Chia lẻ nên làm tròn đến ${formatVnd(1000)}`;
  }
  const absorberShare = amountVnd - base * (n - 1);
  const shares = members.map((m) => ({
    memberId: m.id,
    amountVnd: m.id === absorber.id ? absorberShare : base,
  }));
  const who = absorber.id === payerId ? `${absorber.name} (người trả)` : absorber.name;
  return {
    shares,
    roundingNote: `${note}: ${formatVnd(base)} mỗi người, riêng ${who} ${formatVnd(absorberShare)}.`,
  };
}
