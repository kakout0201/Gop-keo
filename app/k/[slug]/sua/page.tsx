import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CreateTripForm } from "@/components/CreateTripForm";
import { todayVn } from "@/lib/trip-input";
import { getTripView } from "@/lib/view/get-trip-view";

export const metadata: Metadata = { title: "Sửa kèo · Góp Kèo" };

const DAY_MS = 86_400_000;

// Mọi ngày trong khoảng [start, end] (YYYY-MM-DD) để lịch hiện lại đúng các ngày đã chọn.
function expandDays(start: string, end: string): string[] {
  const days: string[] = [];
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += DAY_MS) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

// S1 chế độ sửa (US-08). Chỉ người tạo, khi kèo đang vote; người khác hoặc kèo đã chốt → về trang kèo.
// getTripView đọc cookie nên trang chạy theo request; "hôm nay" tính ở server rồi truyền xuống form.
export default async function EditTripPage({ params }: PageProps<"/k/[slug]/sua">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  if (!view.viewer.isCreator || view.trip.status !== "voting") redirect(`/k/${slug}`);
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header className="flex items-start gap-2">
        <Link
          href={`/k/${slug}`}
          aria-label="Quay lại trang kèo"
          className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <div className="flex flex-col gap-0.5 pt-1.5">
          <h1 className="text-title font-extrabold">Sửa kèo</h1>
          <p className="text-caption text-text-muted">
            Bỏ một ngày hay một chỗ ở thì lượt chọn của nó cũng mất.
          </p>
        </div>
      </header>
      <CreateTripForm
        minDate={todayVn()}
        edit={{
          slug,
          title: view.trip.title,
          days: view.dateOptions.flatMap((o) => expandDays(o.start, o.end)),
          places: view.placeOptions.map((o) => ({
            id: o.id,
            name: o.name,
            pricePerNightVnd: o.pricePerNightVnd,
            url: o.url,
          })),
        }}
      />
    </main>
  );
}
