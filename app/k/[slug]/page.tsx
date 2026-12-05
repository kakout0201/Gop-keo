import { notFound } from "next/navigation";
import { VoteBoard } from "@/components/VoteBoard";
import { getTripView } from "@/lib/view/get-trip-view";

// Tab Kèo: S3 khi đang vote. S6 (đã chốt) làm ở slice 03; tạm hiện bảng vote ở chế độ chỉ xem.
export default async function TripPage({ params }: PageProps<"/k/[slug]">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  return (
    <main className="flex flex-col gap-5 px-4 py-5">
      {view.trip.status === "closed" ? (
        <p className="rounded-card border-2 border-primary-line bg-surface p-3 font-extrabold">
          Đã chốt kèo
        </p>
      ) : null}
      <VoteBoard slug={slug} view={view} />
    </main>
  );
}
