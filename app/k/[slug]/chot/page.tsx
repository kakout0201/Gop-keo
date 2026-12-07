import { notFound, redirect } from "next/navigation";
import { CloseTripForm } from "@/components/CloseTripForm";
import { formatVnd } from "@/lib/domain/money";
import { closingNote, defaultClosingChoice } from "@/lib/view/sections/closing";
import { getTripView } from "@/lib/view/get-trip-view";

// S5 Chốt kèo (P07). Chỉ người tạo, khi kèo đang vote; người khác hoặc kèo đã chốt → về trang kèo.
export default async function ClosePage({ params }: PageProps<"/k/[slug]/chot">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  if (!view.viewer.isCreator || view.trip.status !== "voting") redirect(`/k/${slug}`);
  const { votedCount, memberCount } = view.voteSummary;
  return (
    <main className="flex flex-1 flex-col px-4 py-4">
      <CloseTripForm
        slug={slug}
        subline={`${view.trip.title} · ${votedCount}/${memberCount} đã vote`}
        note={closingNote(view)}
        defaults={defaultClosingChoice(view)}
        dates={view.dateOptions.map((o) => ({
          id: o.id,
          title: o.label,
          votes: o.voterIds.length,
          top: o.leading,
        }))}
        places={view.placeOptions.map((o) => ({
          id: o.id,
          title: o.name,
          detail: o.pricePerNightVnd !== null ? `${formatVnd(o.pricePerNightVnd)}/đêm` : undefined,
          votes: o.voterIds.length,
          top: o.leading,
        }))}
      />
    </main>
  );
}
