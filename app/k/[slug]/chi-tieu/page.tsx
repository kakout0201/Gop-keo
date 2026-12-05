import { notFound } from "next/navigation";
import { getTripView } from "@/lib/view/get-trip-view";

// Trang tạm của slice 02a: ghi khoản chi và số dư (slice 04).
export default async function Page({ params }: PageProps<"/k/[slug]/chi-tieu">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  return (
    <main className="flex flex-1 flex-col gap-2 px-4 py-6">
      <h1 className="text-title font-extrabold">{view.trip.title}</h1>
      <p className="text-body text-text-muted">Chi tiêu: sắp có.</p>
    </main>
  );
}
