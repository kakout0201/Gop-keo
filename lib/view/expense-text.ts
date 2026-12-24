import { CATEGORY_LABEL, type Category } from "@/lib/domain/categories";
import type { ExpenseChangesBanner, ExpenseSnapshot } from "@/lib/domain/changes";
import { formatVnd } from "@/lib/domain/money";
import { formatTime } from "@/lib/domain/text";
import type { Share } from "@/lib/domain/types";

// Câu chữ của tab Chi tiêu (S7, S8, P11). Thuần, không I/O. Màn tiền: không "nè/nha".

type NameOf = (id: string) => string;

// "Mai", "Mai và Thảo", "Hùng, Linh và Tuấn".
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}`;
}

// "21:12" (giờ VN) từ thời điểm ISO.
export function clockTime(iso: string): string {
  return formatTime(iso).split(" ")[0];
}

// Phần mỗi người: "120.000 ₫/người" khi chia đều; "86.000 ₫/người, Tuấn 84.000 ₫" khi có phần khác (AC-10.2).
export function perPersonText(shares: readonly Share[], nameOf: NameOf): string {
  const counts = new Map<number, number>();
  for (const s of shares) counts.set(s.amountVnd, (counts.get(s.amountVnd) ?? 0) + 1);
  let base = shares[0]?.amountVnd ?? 0;
  for (const [amount, count] of counts) if (count > (counts.get(base) ?? 0)) base = amount;
  const odd = shares.filter((s) => s.amountVnd !== base);
  const head = `${formatVnd(base)}/người`;
  if (odd.length === 0 || shares.length < 2) return head;
  return [head, ...odd.map((s) => `${nameOf(s.memberId)} ${formatVnd(s.amountVnd)}`)].join(", ");
}

// "Tuấn trả · chia 5, trừ Mai và Thảo · 120.000 ₫/người" (AC-10.1).
export function expenseLine(
  expense: { payerId: string; shares: readonly Share[]; excludedIds: readonly string[] },
  nameOf: NameOf,
): string {
  const split =
    expense.excludedIds.length > 0
      ? `chia ${expense.shares.length}, trừ ${joinNames(expense.excludedIds.map(nameOf))}`
      : `chia ${expense.shares.length}`;
  return `${nameOf(expense.payerId)} trả · ${split} · ${perPersonText(expense.shares, nameOf)}`;
}

type BannerItem = ExpenseChangesBanner["items"][number];

// Một dòng banner P11 / khoản mới (PRD R10, AC-11.2, AC-11.7).
export function bannerItemText(item: BannerItem, nameOf: NameOf): string {
  const actor = nameOf(item.actorId);
  const time = clockTime(item.at);
  if (item.kind === "created") {
    return `${actor} vừa thêm khoản ${item.expenseTitle} ${formatVnd(item.amountVnd)} (${time}): phần của bạn ${formatVnd(item.myShareAfterVnd)}.`;
  }
  if (item.kind === "deleted") {
    return `${actor} vừa xóa khoản ${item.expenseTitle} ${formatVnd(item.amountVnd)} (${time}). Phần của bạn ${formatVnd(item.myShareBeforeVnd)} không còn tính.`;
  }
  let text = `${actor} vừa sửa khoản ${item.expenseTitle} (${time}): ${item.summary}.`;
  if (item.myShareBeforeVnd > 0 && item.myShareAfterVnd === 0) {
    text += ` Bạn không còn bị tính tiền ${item.expenseTitle.toLocaleLowerCase("vi")}.`;
  } else if (
    item.myShareBeforeVnd !== item.myShareAfterVnd &&
    !item.summary.startsWith("phần của bạn")
  ) {
    text += ` Phần của bạn ${formatVnd(item.myShareBeforeVnd)} → ${formatVnd(item.myShareAfterVnd)}.`;
  }
  return text;
}

// "Hùng, Linh, Tuấn, Nam, Khoa: mỗi người trả thêm 20.000 ₫." (AC-11.2).
export function othersLine(
  group: { memberIds: readonly string[]; deltaVnd: number },
  nameOf: NameOf,
) {
  const names = group.memberIds.map(nameOf).join(", ");
  const verb = group.deltaVnd > 0 ? "trả thêm" : "trả bớt";
  const each = group.memberIds.length > 1 ? "mỗi người " : "";
  return `${names}: ${each}${verb} ${formatVnd(Math.abs(group.deltaVnd))}.`;
}

// Một lần sửa trong "Lịch sử" (AC-11.4): các thay đổi trước → sau.
export function historyChanges(
  before: ExpenseSnapshot | null,
  after: ExpenseSnapshot | null,
  nameOf: NameOf,
): string[] {
  if (!before || !after) return [];
  const changes: string[] = [];
  if (before.title !== after.title) changes.push(`Tên: ${before.title} → ${after.title}`);
  if (before.amountVnd !== after.amountVnd) {
    changes.push(`Số tiền: ${formatVnd(before.amountVnd)} → ${formatVnd(after.amountVnd)}`);
  }
  const label = (c: Category | null | undefined) => (c ? CATEGORY_LABEL[c] : "không có");
  if ((before.category ?? null) !== (after.category ?? null)) {
    changes.push(`Phân loại: ${label(before.category)} → ${label(after.category)}`);
  }
  if (before.payerId !== after.payerId) {
    changes.push(`Người trả: ${nameOf(before.payerId)} → ${nameOf(after.payerId)}`);
  }
  const ids = (s: ExpenseSnapshot) => s.shares.map((x) => x.memberId).join(",");
  if (ids(before) !== ids(after)) {
    changes.push(
      `Chia cho: ${joinNames(before.shares.map((s) => nameOf(s.memberId)))} → ${joinNames(after.shares.map((s) => nameOf(s.memberId)))}`,
    );
  }
  // R3a: số riêng thêm / bỏ / đổi.
  const fixedOf = (s: ExpenseSnapshot, id: string) =>
    s.shares.find((x) => x.memberId === id && x.fixed)?.amountVnd;
  const text = (v: number | undefined) => (v === undefined ? "không có" : formatVnd(v));
  const fixedIds = new Set(
    [...after.shares, ...before.shares].filter((x) => x.fixed).map((x) => x.memberId),
  );
  for (const id of fixedIds) {
    const b = fixedOf(before, id);
    const a = fixedOf(after, id);
    if (a !== b) changes.push(`Phần riêng của ${nameOf(id)}: ${text(b)} → ${text(a)}`);
  }
  return changes;
}
