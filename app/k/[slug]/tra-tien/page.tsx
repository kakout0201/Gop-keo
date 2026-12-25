import Link from "next/link";
import { notFound } from "next/navigation";
import { BreakdownSheet } from "@/components/BreakdownSheet";
import { DebtCard, type DebtCardData } from "@/components/DebtCard";
import { FlashToast } from "@/components/FlashToast";
import { NotClosedYet } from "@/components/NotClosedYet";
import { PaidRow, PaidState, type PaidItem } from "@/components/PaidState";
import { PickNameFirst } from "@/components/PickNameFirst";
import { ProgressCard } from "@/components/ProgressCard";
import { ReceivableList, type ReceivableRow } from "@/components/ReceivableList";
import { formatVnd } from "@/lib/domain/money";
import { transferNote } from "@/lib/domain/text";
import { buildVietQrPayload } from "@/lib/domain/vietqr";
import { qrPngDataUrl } from "@/lib/qr";
import { accountWarningText, breakdownTexts, clockTime, disputeText } from "@/lib/view/pay-text";
import { getTripView } from "@/lib/view/get-trip-view";

// S10 Tab Trả tiền, phần "Bạn cần chuyển" (US-13, US-14, US-18, US-22, P13, P14). Phần người được nợ (S11)
// là của slice 06; ở đây chỉ có lời mời nhập tài khoản (Q9) và dòng "Nhận tiền vào".
export default async function PayPage({ params }: PageProps<"/k/[slug]/tra-tien">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  if (!view.trip.canAddExpense && view.transfers.length === 0)
    return <NotClosedYet view={view} title="Trả tiền" then="ghi chi tiêu rồi trả tiền" />;
  const nameOf = (id: string) => view.members.find((m) => m.id === id)?.name ?? "Ai đó";
  const me = view.me;

  if (!me) {
    return (
      <main className="flex flex-col gap-4 px-4 py-5">
        <Header title={view.trip.title} />
        <PickNameFirst
          slug={slug}
          members={view.members}
          suggestedName={view.viewer.suggestedName}
          purpose="debt"
          text="Chọn tên của bạn để xem bạn cần trả bao nhiêu. Không cần mật khẩu."
        />
      </main>
    );
  }

  const myName = nameOf(view.viewer.memberId!);
  const note = transferNote(view.trip.title, myName);
  const open = me.toPay;
  const mine = view.transfers.filter((l) => l.fromId === view.viewer.memberId);
  const cards: DebtCardData[] = await Promise.all(
    open.map(async (line, i) => {
      const account = view.accounts[line.toId] ?? null;
      const toName = nameOf(line.toId);
      return {
        toId: line.toId,
        toName,
        kind: line.kind,
        amountVnd: line.remainingVnd,
        paidVnd: line.paidVnd,
        index: i + 1,
        total: open.length,
        note,
        account: account
          ? {
              bankName: account.bankName,
              accountNumber: account.accountNumber,
              accountName: account.accountName,
              warning: accountWarningText(toName, account.recentWarning),
            }
          : null,
        qrSrc: account
          ? await qrPngDataUrl(
              buildVietQrPayload({
                bin: account.bankBin,
                accountNumber: account.accountNumber,
                amountVnd: line.remainingVnd,
                note,
              }),
            )
          : null,
        disputeNote: disputeText(toName, line),
      };
    }),
  );
  const paid: PaidItem[] = mine
    .filter((l) => l.remainingVnd === 0 && l.lastPayment)
    .map((l) => ({
      paymentId: l.lastPayment!.id,
      toName: nameOf(l.toId),
      kind: l.kind,
      amountVnd: l.planVnd,
      time: clockTime(l.lastPayment!.at),
      byMe: l.lastPayment!.recordedById === view.viewer.memberId,
      at: l.lastPayment!.at,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
  const breakdown = me.breakdown ? breakdownTexts(me.breakdown, mine, nameOf, me.toReceive) : null;

  const manyPayers = new Set(view.expenses.map((e) => e.payerId)).size > 1;
  const owedLeft = me.toReceive.some((l) => l.remainingVnd > 0);
  const receivingLeft = me.receivingTotalVnd - me.receivedVnd;
  const creditor = me.toReceive.length > 0;
  const memberOf = (id: string) => view.members.find((m) => m.id === id)!;
  const rows: ReceivableRow[] = me.toReceive.map((l) => ({
    member: memberOf(l.fromId),
    kind: l.kind,
    remainingVnd: l.remainingVnd,
    paidVnd: l.paidVnd,
    last: l.lastPayment
      ? {
          paymentId: l.lastPayment.id,
          method: l.lastPayment.method,
          byMe: l.lastPayment.recordedById === view.viewer.memberId,
          amountVnd: l.lastPayment.amountVnd,
        }
      : null,
  }));
  const unpaidCount = rows.filter((r) => r.remainingVnd > 0).length;

  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <Header
        title={view.trip.title}
        receiving={creditor ? formatVnd(me.receivingTotalVnd) : null}
      />
      <FlashToast />
      {creditor ? (
        <>
          {view.progress.totalLines > 0 ? <ProgressCard progress={view.progress} /> : null}
          {me.receivedVnd > 0 ? (
            <section
              aria-label="Bạn đã nhận"
              className="flex flex-col gap-0.5 rounded-card border-2 border-primary-line bg-surface px-4 py-3"
            >
              <p>
                Bạn đã nhận{" "}
                <strong className="whitespace-nowrap">{formatVnd(me.receivedVnd)}</strong>
              </p>
              {unpaidCount > 0 ? (
                <p className="text-caption">
                  Còn <strong className="whitespace-nowrap">{formatVnd(receivingLeft)}</strong> từ{" "}
                  {unpaidCount} người
                </p>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}

      {owedLeft && !me.payoutAccount ? (
        <section className="flex flex-col gap-3 rounded-card border-2 border-primary-line bg-surface px-4 py-4">
          <p>Nhập tài khoản để mọi người quét mã QR chuyển cho bạn.</p>
          <Link
            href={`/k/${slug}/tra-tien/tai-khoan`}
            className="flex h-12 items-center justify-center rounded-full bg-primary font-extrabold text-on-primary"
          >
            Nhập tài khoản nhận tiền
          </Link>
        </section>
      ) : null}
      {me.payoutAccount ? (
        <p className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-2">
          <span>
            Nhận tiền vào: {me.payoutAccount.bankName} ···{me.payoutAccount.accountNumber.slice(-4)}
          </span>
          <Link
            href={`/k/${slug}/tra-tien/tai-khoan`}
            className="flex min-h-11 shrink-0 items-center font-extrabold text-primary-text underline"
          >
            Sửa
          </Link>
        </p>
      ) : null}

      {creditor ? <ReceivableList slug={slug} rows={rows} myName={myName} /> : null}

      {cards.map((card, i) => (
        <div key={`${card.toId}-${card.kind}`} className="flex flex-col gap-2">
          <DebtCard slug={slug} tripTitle={view.trip.title} data={card} defaultOpen={i === 0} />
          {i === 0 && breakdown ? (
            <BreakdownSheet
              {...breakdown}
              manyPayers={manyPayers}
              partPaid={card.paidVnd > 0}
              refund={card.kind === "refund"}
            />
          ) : null}
        </div>
      ))}

      {cards.length === 0 && paid.length > 0 ? (
        <PaidState slug={slug} item={paid[0]} allDone />
      ) : null}
      {(cards.length > 0 ? paid : paid.slice(1)).length > 0 ? (
        <section aria-label="Đã chuyển" className="flex flex-col gap-2">
          <h2 className="text-heading font-extrabold">Đã chuyển</h2>
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {(cards.length > 0 ? paid : paid.slice(1)).map((item) => (
              <PaidRow key={item.paymentId} slug={slug} item={item} />
            ))}
          </ul>
        </section>
      ) : null}

      {cards.length === 0 && paid.length === 0 && !creditor ? (
        <section className="flex flex-col items-center gap-2 rounded-card border border-border bg-surface px-4 py-8 text-center">
          <p className="text-heading font-extrabold">
            {view.expenses.length === 0
              ? "Chưa có khoản chi nào"
              : "Bạn không cần chuyển cho ai nữa."}
          </p>
          {view.expenses.length === 0 ? (
            <p className="text-text-muted">
              Có khoản chi rồi, app tính ai trả ai bao nhiêu và tạo sẵn mã để quét.
            </p>
          ) : null}
        </section>
      ) : null}

      {creditor && unpaidCount > 0 ? (
        <Link
          href={`/k/${slug}/tra-tien/nhac`}
          className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
        >
          Nhắc {unpaidCount} người chưa trả
        </Link>
      ) : null}
    </main>
  );
}

function Header({ title, receiving = null }: { title: string; receiving?: string | null }) {
  return (
    <header className="flex flex-col">
      <h1 className="text-title font-extrabold">Trả tiền</h1>
      <p className="text-caption text-text-muted">
        {receiving ? (
          <>
            Tổng bạn được nhận lại{" "}
            <strong className="whitespace-nowrap text-text">{receiving}</strong>
          </>
        ) : (
          title
        )}
      </p>
    </header>
  );
}
