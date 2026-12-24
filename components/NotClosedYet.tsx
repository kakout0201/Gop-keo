import Link from "next/link";
import type { ReactNode } from "react";
import { FlashToast } from "@/components/FlashToast";
import type { TripView } from "@/lib/view/types";

// Mở thẳng link Lịch trình, Chi tiêu, Trả tiền khi kèo chưa chốt (R2): nói rõ còn thiếu bước nào.
export function NotClosedYet({
  view,
  title,
  then,
  children,
}: {
  view: TripView;
  title: string;
  then: string; // "ghi chi tiêu"
  children?: ReactNode;
}) {
  const creator = view.members.find((m) => m.id === view.creatorMemberId)?.name ?? "";
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header className="flex flex-col gap-0.5">
        <h1 className="text-title font-extrabold">{title}</h1>
        <p className="text-caption text-text-muted">{view.trip.title}</p>
      </header>
      {children}
      <section className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-5">
        <h2 className="text-heading font-extrabold">Kèo chưa chốt</h2>
        <p className="text-text-muted">
          Cả nhóm chọn ngày trước. {view.viewer.isCreator ? "Bạn" : creator} chốt xong thì {then} ở
          đây.
        </p>
        <Link
          href={`/k/${view.trip.slug}`}
          className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
        >
          Về trang chọn ngày
        </Link>
      </section>
      <FlashToast />
    </main>
  );
}
