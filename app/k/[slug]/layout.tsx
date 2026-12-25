import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { TripSkeleton } from "@/components/Skeleton";
import { TabBar } from "@/components/TabBar";
import { afterDi } from "@/lib/domain/reminders";
import { tripMeta } from "@/lib/trip-meta";
import { getTripView } from "@/lib/view/get-trip-view";

export async function generateMetadata({ params }: LayoutProps<"/k/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const meta = await tripMeta(slug);
  if (!meta) return { title: "Góp Kèo" };
  const title = `${meta.creatorName} rủ đi ${afterDi(meta.title)}`;
  const description = "Chạm link chọn ngày bạn đi được, không cần đăng ký.";
  return { title, description, openGraph: { title, description, siteName: "Góp Kèo" } };
}

// Trang kèo: đọc dữ liệu theo từng request (cookie thiết bị), nên đặt trong Suspense (Next 16 + cacheComponents).
// Vì vậy link sai hiện trang 404 nhưng mã HTTP vẫn 200: Next gửi khung trước khi biết kèo có tồn tại hay không (02-architecture D5).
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
      <div className={`flex flex-1 flex-col ${view.trip.tabsOpen ? "pb-[84px]" : "pb-4"}`}>
        {children}
      </div>
      {view.trip.tabsOpen ? (
        <TabBar
          slug={slug}
          dots={view.me?.dots ?? { keo: false, chiTieu: false, traTien: false }}
        />
      ) : null}
    </>
  );
}
