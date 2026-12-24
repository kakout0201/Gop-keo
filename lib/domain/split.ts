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

type FixedShare = Share & { fixed: boolean };
export type FixedSplitResult = { shares: FixedShare[]; roundingNote: string | null };

// "Chia không đều" (PRD R3a, slice 07): người có số riêng trả đúng số đó; phần còn lại chia đều cho những người còn
// lại theo R3 (splitEqual: người trả chịu phần chênh, người trả có số riêng thì người vào kèo sớm nhất còn lại chịu).
// Ca người dùng sửa được → { error }; đầu vào sai (Zod đã chặn) → ném RangeError.
export function splitWithFixed(
  amountVnd: number,
  members: readonly { id: MemberId; name: string }[],
  payerId: MemberId,
  fixed: ReadonlyMap<MemberId, number>,
): FixedSplitResult | { error: string } {
  if (fixed.size === 0) {
    const eq = splitEqual(amountVnd, members, payerId);
    return {
      shares: eq.shares.map((s) => ({ ...s, fixed: false })),
      roundingNote: eq.roundingNote,
    };
  }
  assertVnd(amountVnd);
  const ids = new Set(members.map((m) => m.id));
  let sumFixed = 0;
  for (const [id, v] of fixed) {
    if (!ids.has(id)) throw new RangeError("Số riêng của người không được chia");
    assertVnd(v);
    if (v <= 0) throw new RangeError("Số riêng phải lớn hơn 0");
    sumFixed += v;
  }
  const rest = amountVnd - sumFixed;
  const others = members.filter((m) => !fixed.has(m.id));
  if (rest < 0) {
    return {
      error: `Các phần đã nhập cộng lại ${formatVnd(sumFixed)}, nhiều hơn số tiền ${formatVnd(amountVnd)}.`,
    };
  }
  if (others.length === 0) {
    if (rest !== 0) {
      return {
        error: `Các phần cộng lại phải bằng ${formatVnd(amountVnd)}, còn thiếu ${formatVnd(rest)}.`,
      };
    }
    return {
      shares: members.map((m) => ({ memberId: m.id, amountVnd: fixed.get(m.id)!, fixed: true })),
      roundingNote: null,
    };
  }
  if (rest === 0) {
    const list = others.map((m) => m.name).join(", ");
    return {
      error: `Các phần đã nhập vừa hết ${formatVnd(amountVnd)}, không còn để chia cho ${list}. Bỏ chọn họ hoặc nhập số nhỏ hơn.`,
    };
  }
  const split = splitEqual(rest, others, payerId);
  const eq = new Map(split.shares.map((s) => [s.memberId, s.amountVnd]));
  return {
    shares: members.map((m) =>
      fixed.has(m.id)
        ? { memberId: m.id, amountVnd: fixed.get(m.id)!, fixed: true }
        : { memberId: m.id, amountVnd: eq.get(m.id)!, fixed: false },
    ),
    roundingNote: split.roundingNote,
  };
}
