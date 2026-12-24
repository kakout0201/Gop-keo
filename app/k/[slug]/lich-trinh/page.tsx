import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotClosedYet } from "@/components/NotClosedYet";
import { PickNameLine } from "@/components/PickNameButton";
import { PlanBoard } from "@/components/PlanBoard";
import { getTripView } from "@/lib/view/get-trip-view";

export const metadata: Metadata = { title: "Lịch trình · Góp Kèo" };

// S12 Lịch trình (US-30): ai có link cũng xem, đã chọn tên thì thêm, sửa, xóa được.
export default async function PlanPage({ params }: PageProps<"/k/[slug]/lich-trinh">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  if (!view.trip.tabsOpen)
    return <NotClosedYet view={view} title="Lịch trình" then="lên lịch trình" />;
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header className="flex flex-col gap-0.5">
        <h1 className="text-title font-extrabold">Lịch trình</h1>
        <p className="text-caption text-text-muted">{view.trip.title}</p>
        {view.viewer.memberId ? null : (
          <PickNameLine
            slug={slug}
            members={view.members}
            suggestedName={view.viewer.suggestedName}
          />
        )}
      </header>
      <PlanBoard
        slug={slug}
        tripTitle={view.trip.title}
        days={view.plan}
        planUrl={view.planUrl}
        members={view.members.map((m) => ({ id: m.id, name: m.name }))}
        canEdit={view.viewer.memberId !== null}
      />
    </main>
  );
}
