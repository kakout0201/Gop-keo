import { notFound } from "next/navigation";
import { getTripView } from "@/lib/view/get-trip-view";

// Trang tạm của slice 02a: vote ngày, chỗ và chốt kèo (slice 02b, 03).
export default async function Page({ params }: PageProps<"/k/[slug]">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  return (
    <main className="flex flex-1 flex-col gap-2 px-4 py-6">
      <h1 className="text-title font-extrabold">{view.trip.title}</h1>
      <p className="text-body text-text-muted">Kèo: sắp có.</p>
    </main>
  );
}
