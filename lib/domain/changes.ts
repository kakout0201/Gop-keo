import type { Category } from "./categories";
import { formatVnd } from "./money";
import type { MemberId, Payment, Share, TransferLine } from "./types";

// Banner thay đổi chi tiêu (PRD R10, P11): khoản chi do NGƯỜI KHÁC thêm/sửa/xóa làm đổi phần của tôi (phần phải trả,
// hoặc số được nhận khi tôi là người trả) kể từ lần "Đã hiểu" gần nhất.

export type ExpenseSnapshot = {
  title: string;
  amountVnd: number;
  payerId: MemberId;
  shares: Share[];
  category?: Category | null;
};

export type ExpenseEvent = {
  id: number;
  expenseId: string;
  kind: "expense_created" | "expense_updated" | "expense_deleted";
  actorId: MemberId;
  at: string;
  before: ExpenseSnapshot | null;
  after: ExpenseSnapshot | null;
};

export type ExpenseChangesBanner = {
  upToEventId: number;
  items: {
    eventId: number;
    kind: "created" | "updated" | "deleted";
    actorId: MemberId;
    at: string;
    expenseTitle: string;
    amountVnd: number;
    summary: string;
    myShareBeforeVnd: number;
    myShareAfterVnd: number;
  }[];
  myOweBeforeVnd: number;
  myOweNowVnd: number;
  myPaidVnd: number;
  refund?: { fromId: MemberId; amountVnd: number };
  extraToPayVnd?: number;
  others: { memberIds: MemberId[]; deltaVnd: number }[];
};

export type ChangesInput = {
  me: MemberId;
  myBalanceNowVnd: number; // số dư hiện tại của tôi (PRD R4)
  events: readonly ExpenseEvent[]; // mọi sự kiện khoản chi của kèo, mọi thứ tự
  seenUpToId: number; // member_reads.expense_events_seen_id
  lines: readonly TransferLine[]; // kế hoạch chuyển hiện tại
  payments: readonly Payment[];
  joinOrder: ReadonlyMap<MemberId, number>;
};

const shareOf = (s: ExpenseSnapshot | null, id: MemberId) =>
  s?.shares.find((x) => x.memberId === id)?.amountVnd ?? 0;
const position = (s: ExpenseSnapshot | null, id: MemberId) =>
  (s?.payerId === id ? s.amountVnd : 0) - shareOf(s, id);

function summarize(e: ExpenseEvent, me: MemberId): string {
  if (e.kind === "expense_deleted") return "đã xóa";
  if (e.kind === "expense_created") return `phần của bạn ${formatVnd(shareOf(e.after, me))}`;
  const before = e.before;
  const after = e.after;
  if (before && after && before.shares.length !== after.shares.length) {
    return `chia ${before.shares.length} người → chia ${after.shares.length} người`;
  }
  if (before && after && before.amountVnd !== after.amountVnd) {
    return `${formatVnd(before.amountVnd)} → ${formatVnd(after.amountVnd)}`;
  }
  if (before && after && before.payerId !== after.payerId) return "đổi người trả";
  return `phần của bạn ${formatVnd(shareOf(before, me))} → ${formatVnd(shareOf(after, me))}`;
}

export function buildChangesBanner(input: ChangesInput): ExpenseChangesBanner | null {
  const { me, events, seenUpToId, lines, payments, joinOrder } = input;
  const unseen = events.filter((e) => e.id > seenUpToId).sort((a, b) => a.id - b.id);
  const relevant = unseen.filter(
    (e) =>
      e.actorId !== me &&
      (shareOf(e.before, me) !== shareOf(e.after, me) ||
        position(e.before, me) !== position(e.after, me)),
  );
  if (relevant.length === 0) return null;

  const myDelta = relevant.reduce(
    (sum, e) => sum + position(e.after, me) - position(e.before, me),
    0,
  );
  const balanceBefore = input.myBalanceNowVnd - myDelta;

  const otherDelta = new Map<MemberId, number>();
  // Khoản người khác mới thêm (kể cả sau đó sửa hay xóa) không phải "thay đổi" với người khác: trước đó chưa có.
  const fresh = new Set(relevant.filter((e) => e.before === null).map((e) => e.expenseId));
  for (const e of relevant) {
    if (e.before === null || fresh.has(e.expenseId)) continue;
    const ids = new Set([...e.before.shares, ...(e.after?.shares ?? [])].map((s) => s.memberId));
    for (const id of ids) {
      if (id === me) continue;
      otherDelta.set(id, (otherDelta.get(id) ?? 0) + shareOf(e.after, id) - shareOf(e.before, id));
    }
  }
  const groups = new Map<number, MemberId[]>();
  for (const [id, delta] of otherDelta) {
    if (delta === 0) continue;
    groups.set(delta, [...(groups.get(delta) ?? []), id]);
  }
  const order = (id: MemberId) => joinOrder.get(id) ?? Number.MAX_SAFE_INTEGER;
  const others = [...groups]
    .map(([deltaVnd, memberIds]) => ({
      deltaVnd,
      memberIds: memberIds.sort((a, b) => order(a) - order(b)),
    }))
    .sort((a, b) => b.deltaVnd - a.deltaVnd);

  let myPaidVnd = 0;
  for (const p of payments) {
    if (p.voidedAt) continue;
    if (p.fromId === me) myPaidVnd += p.amountVnd;
    if (p.toId === me) myPaidVnd -= p.amountVnd;
  }

  const banner: ExpenseChangesBanner = {
    upToEventId: unseen[unseen.length - 1].id,
    items: relevant
      .slice()
      .reverse()
      .map((e) => {
        const shown = (e.after ?? e.before)!; // mọi sự kiện có ít nhất một trong hai
        return {
          eventId: e.id,
          kind:
            e.kind === "expense_created"
              ? "created"
              : e.kind === "expense_deleted"
                ? "deleted"
                : "updated",
          actorId: e.actorId,
          at: e.at,
          expenseTitle: shown.title,
          amountVnd: shown.amountVnd,
          summary: summarize(e, me),
          myShareBeforeVnd: shareOf(e.before, me),
          myShareAfterVnd: shareOf(e.after, me),
        };
      }),
    myOweBeforeVnd: Math.max(0, -balanceBefore),
    myOweNowVnd: Math.max(0, -input.myBalanceNowVnd),
    myPaidVnd,
    others,
  };

  const refund = lines
    .filter((l) => l.kind === "refund" && l.toId === me && l.remainingVnd > 0)
    .sort((a, b) => b.remainingVnd - a.remainingVnd)[0];
  if (refund) banner.refund = { fromId: refund.fromId, amountVnd: refund.remainingVnd };
  if (myPaidVnd > 0) {
    const extra = lines
      .filter((l) => l.kind === "pay" && l.fromId === me)
      .reduce((sum, l) => sum + l.remainingVnd, 0);
    if (extra > 0) banner.extraToPayVnd = extra;
  }
  return banner;
}
