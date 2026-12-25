import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityList } from "@/components/ActivityList";
import { JustClosedNote } from "@/components/JustClosedNote";
import { PickNameButton } from "@/components/PickNameButton";
import { RemoveMemberButton } from "@/components/RemoveMember";
import { PinnedSummary } from "@/components/PinnedSummary";
import { ProgressCard } from "@/components/ProgressCard";
import { ReopenVoting } from "@/components/ReopenVoting";
import { ViewerLine } from "@/components/ViewerName";
import { ViewMyDebtButton } from "@/components/ViewMyDebtButton";
import { VoteBoard } from "@/components/VoteBoard";
import { formatVnd } from "@/lib/domain/money";
import { getTripView } from "@/lib/view/get-trip-view";
import { voteView } from "@/lib/view/optimistic-votes";

// Tab Kèo. Đang vote: S3 (bảng vote) + nút "Chốt kèo" / "Sửa kèo" cho người tạo.
// Đã chốt: S6 — thẻ ghim, thẻ "Bạn cần trả" (P12) hoặc lời mời chọn tên (P18), chi tiêu, tiến độ cả nhóm,
// "Chọn lại ngày đi" cho người tạo.
export default async function TripPage({ params, searchParams }: PageProps<"/k/[slug]">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();

  const others = view.members.filter((m) => m.id !== view.creatorMemberId);

  if (view.trip.status === "voting") {
    return (
      <main className="flex flex-col gap-5 px-4 py-5">
        <VoteBoard slug={slug} view={voteView(view)} />
        {view.viewer.isCreator ? (
          <div className="flex flex-col gap-3">
            <p className="text-center text-caption text-text-muted">
              Khi mọi người chọn xong, bạn chốt kèo. Sau đó cả nhóm lên lịch trình và ghi chi tiêu.
            </p>
            <Link
              href={`/k/${slug}/chot`}
              className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
            >
              Chốt kèo
            </Link>
            <Link
              href={`/k/${slug}/sua`}
              className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
            >
              Sửa kèo
            </Link>
            <RemoveMemberButton slug={slug} members={others} />
          </div>
        ) : null}
        {/* Tab Chi tiêu chưa mở thì đây là chỗ duy nhất thấy "vừa mở kèo trên máy khác" (R12) và khoản đã xóa (R9). */}
        {view.trip.canAddExpense || view.activity.length === 0 ? null : (
          <details>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center font-bold text-primary-text underline [&::-webkit-details-marker]:hidden">
              Xem hoạt động của kèo
            </summary>
            <ActivityList activity={view.activity} />
          </details>
        )}
      </main>
    );
  }

  const creator = view.members.find((m) => m.id === view.creatorMemberId);
  const me = view.members.find((m) => m.id === view.viewer.memberId);
  const who = view.viewer.isCreator ? "Bạn" : (creator?.name ?? "");
  const justClosed = (await searchParams)["da-chot"] === "1";
  const nameOf = (id: string) => view.members.find((m) => m.id === id)?.name ?? "Ai đó";
  const planCount = view.plan.reduce((n, d) => n + d.items.length, 0);
  const owing = view.me?.toPay ?? [];
  // Xóa hết khoản chi mà còn tiền phải hoàn thì vẫn là đang tính tiền, không phải "Chưa có khoản chi nào".
  const hasMoney = view.expenses.length > 0 || view.transfers.some((l) => l.remainingVnd > 0);
  const incoming =
    view.expenses.length > 0 ? [] : (view.me?.toReceive ?? []).filter((l) => l.remainingVnd > 0);
  const refund = owing.every((l) => l.kind === "refund");
  const debt = owing.length
    ? {
        label: refund ? "Bạn cần hoàn lại" : "Bạn cần trả",
        verb: refund ? "Hoàn lại" : "Trả",
        totalVnd: owing.reduce((sum, l) => sum + l.remainingVnd, 0),
        names: owing.map((l) => nameOf(l.toId)).join(", "),
        waiting: view.members
          .filter((m) => !m.hasPayoutAccount && owing.some((l) => l.toId === m.id))
          .map((m) => m.name)
          .join(", "),
      }
    : null;
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header className="flex flex-col gap-0.5">
        <h1 className="text-title font-extrabold">{view.trip.title}</h1>
        <p className="text-caption text-text-muted">
          {who} rủ · {view.members.length} người
        </p>
        <ViewerLine
          slug={slug}
          members={view.members}
          suggestedName={view.viewer.suggestedName}
          me={
            me
              ? {
                  name: me.name,
                  hasPayoutAccount: me.hasPayoutAccount,
                  isOriginDevice: view.viewer.isOriginDevice,
                  removableId: view.viewer.isCreator ? null : me.id,
                }
              : null
          }
        />
      </header>
      <JustClosedNote slug={slug} justClosed={justClosed} />
      <PinnedSummary view={view} />
      <Link
        href={`/k/${slug}/lich-trinh`}
        className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3"
      >
        <span className="font-extrabold">Lịch trình</span>
        <span className="text-caption text-text-muted">
          {planCount ? `${planCount} mục` : "Chưa có gì, lên kế hoạch nha"}
        </span>
      </Link>
      {!hasMoney ? (
        <section className="flex flex-col items-center gap-2 rounded-card border border-dashed border-border-strong px-6 py-6 text-center">
          <span
            aria-hidden="true"
            className="flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary-text"
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
            </svg>
          </span>
          <h2 className="font-extrabold">Chưa có khoản chi nào</h2>
          <p className="text-body text-text-muted">
            Ai trả tiền chung thì ghi vào đây. App tính mỗi người phải trả bao nhiêu.
          </p>
        </section>
      ) : (
        <>
          {debt ? (
            <section
              aria-label={debt.label}
              className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-4"
            >
              <p className="text-text-muted">{debt.label}</p>
              <p className="text-money font-extrabold whitespace-nowrap tabular-nums">
                {formatVnd(debt.totalVnd)}
              </p>
              <p>
                gửi {debt.names} ·{" "}
                {debt.waiting
                  ? `chờ ${debt.waiting} nhập tài khoản`
                  : "có mã QR, chuyển trong 1 phút"}
              </p>
            </section>
          ) : null}
          {incoming.length ? (
            <section
              aria-label="Bạn được nhận lại"
              className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-4"
            >
              <p className="text-text-muted">Bạn được nhận lại</p>
              <p className="text-money font-extrabold whitespace-nowrap tabular-nums">
                {formatVnd(incoming.reduce((sum, l) => sum + l.remainingVnd, 0))}
              </p>
              <p>chờ {incoming.map((l) => nameOf(l.fromId)).join(", ")} hoàn lại</p>
            </section>
          ) : null}
          {!view.me ? (
            <PickNameButton
              slug={slug}
              members={view.members}
              suggestedName={view.viewer.suggestedName}
              className="flex flex-col gap-1 rounded-card border border-dashed border-border-strong px-4 py-4 text-left"
            >
              <span className="font-extrabold">Bạn là ai trong nhóm?</span>
              <span className="text-text-muted">
                Chọn tên một lần là thấy ngay bạn cần trả bao nhiêu và mã QR. Không cần mật khẩu.
              </span>
            </PickNameButton>
          ) : null}
          <Link
            href={`/k/${slug}/chi-tieu`}
            className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3"
          >
            <span className="flex flex-col">
              <span className="font-extrabold">Chi tiêu</span>
              <span className="text-caption text-text-muted">
                {view.totals.expenseCount} khoản ·{" "}
                <span className="whitespace-nowrap">{formatVnd(view.totals.expenseSumVnd)}</span>
              </span>
            </span>
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
          {view.progress.totalLines > 0 ? <ProgressCard progress={view.progress} /> : null}
        </>
      )}
      {debt ? (
        <Link
          href={`/k/${slug}/tra-tien`}
          className="flex min-h-14 items-center justify-center rounded-full bg-primary px-4 text-center text-[18px] font-extrabold text-on-primary"
        >
          {debt.verb} {formatVnd(debt.totalVnd)} cho {debt.names}
        </Link>
      ) : !view.me && hasMoney ? (
        <ViewMyDebtButton
          slug={slug}
          members={view.members}
          suggestedName={view.viewer.suggestedName}
        />
      ) : (
        <Link
          href={`/k/${slug}/chi-tieu/them`}
          className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
        >
          Thêm khoản chi
        </Link>
      )}
      {view.viewer.isCreator ? (
        <>
          <ReopenVoting slug={slug} multi={view.dateOptions.some((o) => o.destination)} />
          <RemoveMemberButton slug={slug} members={others} />
        </>
      ) : null}
      {me ? (
        <Link
          href={`/tao?tu=${slug}`}
          className="flex min-h-11 items-center justify-center font-bold text-primary-text underline"
        >
          Tạo kèo mới với nhóm này
        </Link>
      ) : null}
    </main>
  );
}
