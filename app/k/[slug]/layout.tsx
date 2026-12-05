import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { TripSkeleton } from "@/components/Skeleton";
import { TabBar } from "@/components/TabBar";
import { getTripView } from "@/lib/view/get-trip-view";

// Trang kèo: đọc dữ liệu theo từng request (cookie thiết bị), nên đặt trong Suspense (Next 16 + cacheComponents).
export default function TripLayout({ children, params }: LayoutProps<"/k/[slug]">) {
  return (
    <Suspense fallback={<TripSkeleton />}>
      <TripShell params={params}>{children}</TripShell>
    </Suspense>
  );
}

async function TripShell({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  return (
    <>
      <AutoRefresh />
      <div className="flex flex-1 flex-col pb-[84px]">{children}</div>
      <TabBar slug={slug} dots={view.me?.dots ?? { keo: false, chiTieu: false, traTien: false }} />
    </>
  );
}
