import { notFound } from "next/navigation";
import { getTripView } from "@/lib/view/get-trip-view";

// Trang tạm của slice 02a: mã QR và tiến độ trả tiền (slice 05, 06).
export default async function Page({ params }: PageProps<"/k/[slug]/tra-tien">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  return (
    <main className="flex flex-1 flex-col gap-2 px-4 py-6">
      <h1 className="text-title font-extrabold">{view.trip.title}</h1>
      <p className="text-body text-text-muted">Trả tiền: sắp có.</p>
    </main>
  );
}
