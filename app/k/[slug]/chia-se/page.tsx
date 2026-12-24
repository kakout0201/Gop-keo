import { notFound } from "next/navigation";
import { ShareInvite } from "@/components/ShareInvite";
import { INVITE_TO } from "@/lib/domain/reminders";
import { requestOrigin } from "@/lib/origin";
import { getTripView } from "@/lib/view/get-trip-view";

// S2 — màn đẩy lên sau khi tạo kèo (thanh tab ẩn ở màn này).
export default async function SharePage({ params }: PageProps<"/k/[slug]/chia-se">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  const creator = view.members.find((m) => m.id === view.creatorMemberId);
  const joined = view.members.filter((m) => m.id !== view.creatorMemberId);
  const kind =
    view.trip.status === "closed"
      ? "closed"
      : view.dateOptions.some((o) => o.destination)
        ? "places"
        : "dates";
  return (
    <main className="flex flex-1 flex-col gap-4 px-4 py-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-title font-extrabold">{view.trip.title}</h1>
        <p className="text-body font-bold">Kèo của bạn đã sẵn sàng</p>
        <p className="text-caption text-text-muted">
          Gửi link vào nhóm Zalo để cả nhóm {INVITE_TO[kind]} nha!
        </p>
      </header>
      <ShareInvite
        origin={await requestOrigin()}
        slug={slug}
        title={view.trip.title}
        creatorName={creator?.name ?? ""}
        joined={joined}
        kind={kind}
      />
    </main>
  );
}
