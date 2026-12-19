import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityList } from "@/components/ActivityList";
import { BalanceList } from "@/components/BalanceList";
import { ChangesBanner } from "@/components/ChangesBanner";
import { ExpenseRow } from "@/components/ExpenseRow";
import { FlashToast } from "@/components/FlashToast";
import { SummaryImage } from "@/components/SummaryImage";
import { formatVnd } from "@/lib/domain/money";
import { getTripView } from "@/lib/view/get-trip-view";
import { summaryData } from "@/lib/view/summary-image";

// S8 Tab Chi tiêu (US-10, US-11, P10, P11): banner thay đổi, khoản chi, số dư từng người, hoạt động.
export default async function ExpensesPage({ params }: PageProps<"/k/[slug]/chi-tieu">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();

  const nameOf = (id: string) => view.members.find((m) => m.id === id)?.name ?? "Ai đó";
  const viewerId = view.viewer.memberId;
  const myBalance = view.balances.find((b) => b.memberId === viewerId)?.balanceVnd ?? 0;
  const addHref = `/k/${slug}/chi-tieu/them`;
  const empty = view.expenses.length === 0;

  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header>
        <h1 className="text-title font-extrabold">{view.trip.title}</h1>
        <p className="text-caption text-text-muted">
          Chi tiêu · {view.totals.expenseCount} khoản ·{" "}
          <strong className="tabular-nums">{formatVnd(view.totals.expenseSumVnd)}</strong>
        </p>
      </header>

      {view.me?.unseenChanges && viewerId ? (
        <ChangesBanner
          slug={slug}
          banner={view.me.unseenChanges}
          members={view.members.map((m) => ({ id: m.id, name: m.name }))}
          viewerId={viewerId}
        />
      ) : null}

      {empty ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-4 py-8 text-center">
          <p className="text-heading font-extrabold">Chưa có khoản chi nào</p>
          <p className="text-text-muted">
            Ai trả gì thì ghi lại, app sẽ tính mỗi người phải trả bao nhiêu.
          </p>
        </div>
      ) : (
        <>
          {viewerId ? (
            <p className="flex items-center justify-between gap-3 rounded-card border-2 border-primary-line bg-surface px-4 py-3">
              <span>
                Bạn ({nameOf(viewerId)}){" "}
                {myBalance > 0 ? "được nhận" : myBalance < 0 ? "phải trả" : "không nợ ai"}
              </span>
              {myBalance !== 0 ? (
                <span className="text-heading font-extrabold whitespace-nowrap tabular-nums">
                  {formatVnd(Math.abs(myBalance))}
                </span>
              ) : null}
            </p>
          ) : null}
          <section aria-label="Các khoản chi">
            <ul className="flex flex-col gap-2">
              {view.expenses.map((e) => (
                <ExpenseRow key={e.id} slug={slug} expense={e} nameOf={nameOf} />
              ))}
            </ul>
          </section>
          <BalanceList balances={view.balances} nameOf={nameOf} viewerId={viewerId} />
          <SummaryImage
            data={summaryData(view, new Date().toISOString())}
            fileName="gopkeo-tong-ket.png"
          />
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
