import { findBank } from "@/lib/domain/banks";
import { explainMyShare } from "@/lib/domain/explain";
import { canEditPayoutAccount } from "@/lib/domain/permissions";
import { progress } from "@/lib/domain/progress";
import { nameKey } from "@/lib/domain/text";
import { recentWarning } from "@/lib/domain/warnings";
import type { PayoutAccountRow, TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import { tripMoney } from "@/lib/view/money";
import type { PayoutAccountView, TripView } from "@/lib/view/types";

// Slice 05 (PRD R5 R6 R7 R10 R12, Q4 Q9): kế hoạch chuyển, tiến độ, phần của tôi, tài khoản nhận tiền.
// Số TK chỉ đưa xuống cho người đã chọn tên, và chỉ của người tôi phải chuyển (me.toPay) cộng TK của chính tôi.
export function applyPayments(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  const money = tripMoney(bundle);
  view.transfers = money.lines;
  view.progress = progress(money.lines);

  const accountOf = new Map(bundle.payoutAccounts.map((a) => [a.member_id, a]));
  for (const m of view.members) m.hasPayoutAccount = accountOf.has(m.id);

  const me = ctx.viewerMemberId;
  if (!me || !view.me) return;

  // me.toPay: chỉ dòng còn phải chuyển (04-contracts §2); dòng đã xong đọc từ view.transfers.
  const toPay = money.lines.filter((l) => l.fromId === me && l.remainingVnd > 0);
  const toReceive = money.lines.filter((l) => l.toId === me);
  view.me.toPay = toPay;
  view.me.toReceive = toReceive;
  view.me.receivingTotalVnd = toReceive.reduce((sum, l) => sum + l.planVnd, 0);
  view.me.receivedVnd = toReceive.reduce((sum, l) => sum + l.paidVnd, 0);

  const mine = accountOf.get(me);
  view.me.payoutAccount = mine ? toView(mine, bundle, ctx.now) : null;
  view.me.breakdown =
    money.expenses.length > 0 || toPay.length > 0
      ? explainMyShare(me, money.expenses, money.payments)
      : null;
  view.me.canEditPayoutAccount = ctx.viewerLink
    ? canEditPayoutAccount(
        { claimedVia: ctx.viewerLink.claimed_via, claimedAt: ctx.viewerLink.created_at },
        ctx.now,
      )
    : { ok: true };

  for (const line of toPay) {
    const account = accountOf.get(line.toId);
    if (account) view.accounts[line.toId] = toView(account, bundle, ctx.now);
  }

  // R10 Q9: còn dòng phải chuyển, hoặc được nợ mà chưa nhập tài khoản.
  const stillToPay = toPay.length > 0;
  const owedWithoutAccount = !mine && toReceive.some((l) => l.remainingVnd > 0);
  view.me.dots.traTien = stillToPay || owedWithoutAccount;
}

// Xóa "Linh" rồi lập "Linh" khác (hoặc đổi tên khác thành "Linh") thì tài khoản của tên đó phải có cảnh báo (R12.5).
function nameReusedAt(memberId: string, bundle: TripBundle): string | null {
  const key = nameKey(bundle.members.find((m) => m.id === memberId)?.display_name ?? "");
  const same = (kind: string, field: string) =>
    bundle.events.filter((e) => e.kind === kind && nameKey(String(e.payload[field])) === key);
  const removed = same("member_removed", "name");
  if (!removed.length) return null;
  return [...removed, ...same("member_renamed", "to")]
    .map((e) => e.created_at)
    .sort()
    .at(-1)!;
}

function toView(row: PayoutAccountRow, bundle: TripBundle, now: Date): PayoutAccountView {
  return {
    memberId: row.member_id,
    bankBin: row.bank_bin,
    bankName: findBank(row.bank_bin)?.shortName ?? row.bank_bin,
    accountNumber: row.account_number,
    accountName: row.account_name,
    recentWarning: recentWarning(
      {
        changedAt: row.changed_at,
        savedFromClaimedDevice: row.saved_from_claimed_device,
        updatedAt: row.updated_at,
        nameReusedAt: nameReusedAt(row.member_id, bundle),
      },
      now,
    ),
  };
}
