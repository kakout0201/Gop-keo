import { notFound, redirect } from "next/navigation";
import { CloseTripForm } from "@/components/CloseTripForm";
import { formatVnd } from "@/lib/domain/money";
import { closingNote, defaultDate, defaultPlaceId } from "@/lib/view/sections/closing";
import { getTripView } from "@/lib/view/get-trip-view";

// S5 Chốt kèo (P07). Chỉ người tạo, khi kèo đang vote; người khác hoặc kèo đã chốt → về trang kèo.
export default async function ClosePage({ params }: PageProps<"/k/[slug]/chot">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  if (!view.viewer.isCreator || view.trip.status !== "voting") redirect(`/k/${slug}`);
  const { votedCount, memberCount } = view.voteSummary;
  const multi = view.dateOptions.some((o) => o.destination);
  return (
    <main className="flex flex-1 flex-col px-4 py-4">
      <CloseTripForm
        // Sửa kèo xong mở lại thì chọn sẵn lại từ đầu; phiếu mới tới thì giữ lựa chọn người chốt đang bấm.
        key={[
          multi,
          ...view.dateOptions.map((o) => `${o.id}${o.destination ?? ""}`),
          ...view.placeOptions.map((o) => `${o.id}${o.destination ?? ""}`),
        ].join()}
        slug={slug}
        subline={`${view.trip.title} · ${votedCount}/${memberCount} đã chọn`}
        note={closingNote(view)}
        defaultDateId={defaultDate(view).id}
        dates={view.dateOptions.map((o) => ({
          id: o.id,
          title: o.destination ?? o.label,
          detail: o.destination ? o.label : undefined,
          // P07: dòng tóm tắt không có thứ ("21–22/11 · Homestay Biển Xanh").
          short: [o.destination, o.label.split(" ").pop()].filter(Boolean).join(" "),
          votes: o.voterIds.length,
          top: o.leading,
          destination: o.destination,
          placeId: defaultPlaceId(view, o.destination),
        }))}
        multi={multi}
        places={view.placeOptions.map((o) => ({
          id: o.id,
          title: o.name,
          short: o.name,
          detail: o.pricePerNightVnd !== null ? `${formatVnd(o.pricePerNightVnd)}/đêm` : undefined,
          votes: o.voterIds.length,
          top: o.leading,
          destination: o.destination,
        }))}
      />
    </main>
  );
}
