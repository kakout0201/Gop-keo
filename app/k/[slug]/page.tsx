import Link from "next/link";
import { notFound } from "next/navigation";
import { PinnedSummary } from "@/components/PinnedSummary";
import { ReopenVoting } from "@/components/ReopenVoting";
import { VoteBoard } from "@/components/VoteBoard";
import { getTripView } from "@/lib/view/get-trip-view";

// Tab Kèo. Đang vote: S3 (bảng vote) + nút "Chốt kèo" / "Sửa kèo" cho người tạo.
// Đã chốt: S6 — thẻ ghim, trạng thái trống chi tiêu, "Mở lại vote" cho người tạo. Thẻ nợ là của slice 05.
export default async function TripPage({ params, searchParams }: PageProps<"/k/[slug]">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();

  if (view.trip.status === "voting") {
    return (
      <main className="flex flex-col gap-5 px-4 py-5">
        <VoteBoard slug={slug} view={view} />
        {view.viewer.isCreator ? (
          <div className="flex flex-col gap-3">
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
          </div>
        ) : null}
      </main>
    );
  }

  const creator = view.members.find((m) => m.id === view.creatorMemberId);
  const who = view.viewer.isCreator ? "Bạn" : (creator?.name ?? "");
  const justClosed = (await searchParams)["da-chot"] === "1";
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header className="flex flex-col gap-0.5">
        <h1 className="text-title font-extrabold">{view.trip.title}</h1>
        <p className="text-caption text-text-muted">
          {who} rủ · {view.members.length} người
        </p>
      </header>
      <PinnedSummary view={view} />
      {view.expenses.length === 0 ? (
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
            Đi chơi xong, ai ứng tiền thì ghi vào đây nha. App tự chia và tạo mã QR cho từng người.
          </p>
        </section>
      ) : null}
      <Link
        href={`/k/${slug}/chi-tieu/them`}
        className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
      >
        Thêm khoản chi
      </Link>
      <ReopenVoting slug={slug} canReopen={view.viewer.isCreator} justClosed={justClosed} />
    </main>
  );
}
