import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityList } from "@/components/ActivityList";
import { BalanceList } from "@/components/BalanceList";
import { ChangesBanner } from "@/components/ChangesBanner";
import { ExpenseRow } from "@/components/ExpenseRow";
import { FlashToast } from "@/components/FlashToast";
import { NotClosedYet } from "@/components/NotClosedYet";
import { SummaryImage } from "@/components/SummaryImage";
import { formatVnd } from "@/lib/domain/money";
import { getTripView } from "@/lib/view/get-trip-view";
import { leftTexts } from "@/lib/view/pay-text";
import { memoryData, summaryData } from "@/lib/view/summary-image";

// S8 Tab Chi tiêu (US-10, US-11, P10, P11): banner thay đổi, khoản chi, ai trả thêm ai nhận lại, hoạt động.
export default async function ExpensesPage({ params }: PageProps<"/k/[slug]/chi-tieu">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  const nameOf = (id: string) => view.members.find((m) => m.id === id)?.name ?? "Ai đó";
  const viewerId = view.viewer.memberId;
  const banner =
    view.me?.unseenChanges && viewerId ? (
      <ChangesBanner
        slug={slug}
        banner={view.me.unseenChanges}
        members={view.members.map((m) => ({ id: m.id, name: m.name }))}
        removed={view.removedMembers}
        viewerId={viewerId}
      />
    ) : null;
  const myBalance = view.balances.find((b) => b.memberId === viewerId)?.balanceVnd ?? 0;
  const empty = view.expenses.length === 0;
  // Xóa hết khoản chi mà còn tiền phải hoàn: vẫn hiện số của tôi, khớp với tab Trả tiền.
  const myLeft =
    viewerId && (!empty || view.transfers.some((l) => l.remainingVnd > 0)) ? (
      <div className="flex flex-col gap-1 rounded-card border-2 border-primary-line bg-surface px-4 py-3">
        {leftTexts(view.transfers, viewerId, myBalance).map((t) => (
          <p key={t.label} className="flex items-center justify-between gap-3">
            <span>
              Bạn ({nameOf(viewerId)}) {t.label}
            </span>
            {t.vnd ? (
              <span className="text-heading font-extrabold whitespace-nowrap tabular-nums">
                {formatVnd(t.vnd)}
              </span>
            ) : null}
          </p>
        ))}
      </div>
    ) : null;
  // Mở lại rồi xóa hết khoản chi: vẫn phải đọc được banner, không thì chấm đỏ không tắt được.
  if (!view.trip.canAddExpense)
    return (
      <NotClosedYet view={view} title="Chi tiêu" then="ghi chi tiêu">
        {banner}
        {myLeft}
      </NotClosedYet>
    );

  const addHref = `/k/${slug}/chi-tieu/them`;

  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header>
        <h1 className="text-title font-extrabold">{view.trip.title}</h1>
        <p className="text-caption text-text-muted">
          Chi tiêu · {view.totals.expenseCount} khoản ·{" "}
          <strong className="tabular-nums">{formatVnd(view.totals.expenseSumVnd)}</strong>
        </p>
      </header>

      {banner}
      {myLeft}

      {empty ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-4 py-8 text-center">
          <p className="text-heading font-extrabold">Chưa có khoản chi nào</p>
          <p className="text-text-muted">
            Ai trả tiền chung thì ghi vào đây. App tính mỗi người phải trả bao nhiêu.
          </p>
        </div>
      ) : (
        <>
          <section aria-label="Các khoản chi">
            <ul className="flex flex-col gap-2">
              {view.expenses.map((e) => (
                <ExpenseRow key={e.id} slug={slug} expense={e} nameOf={nameOf} />
              ))}
            </ul>
          </section>
          <BalanceList
            balances={view.balances}
            transfers={view.transfers}
            nameOf={nameOf}
            viewerId={viewerId}
          />
          <SummaryImage summary={summaryData(view)} memory={memoryData(view)} />
        </>
      )}

      <ActivityList activity={view.activity} />

      {/* Nền đặc tới sát thanh tab (68px): nội dung cuộn qua không lộ ra quanh nút. */}
      <div className="sticky bottom-[68px] z-10 -mx-4 bg-background px-4 pt-2 pb-4">
        <Link
          href={addHref}
          className="flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary"
        >
          Thêm khoản chi
        </Link>
      </div>
      <FlashToast />
    </main>
  );
}
