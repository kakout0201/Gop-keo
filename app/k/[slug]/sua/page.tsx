import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CreateTripForm } from "@/components/CreateTripForm";
import { PushHeader } from "@/components/PushHeader";
import { nameKey } from "@/lib/domain/text";
import { todayVn } from "@/lib/trip-input";
import { getTripView } from "@/lib/view/get-trip-view";

export const metadata: Metadata = { title: "Sửa kèo · Góp Kèo" };

// S1 chế độ sửa (US-08). Chỉ người tạo, khi kèo đang vote; người khác hoặc kèo đã chốt → về trang kèo.
// getTripView đọc cookie nên trang chạy theo request; "hôm nay" tính ở server rồi truyền xuống form.
export default async function EditTripPage({ params }: PageProps<"/k/[slug]/sua">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  if (!view.viewer.isCreator || view.trip.status !== "voting") redirect(`/k/${slug}`);
  // Mỗi nơi đi một nhóm; kèo chỉ chọn ngày thì đúng một nhóm không tên.
  const names = [...new Set(view.dateOptions.map((o) => o.destination))];
  // Kèo nhiều nơi tạo trước v1.5: chỗ ở chưa ghi thuộc nơi nào, đoán theo tên ("Homestay Đà Lạt"), không được thì nơi đầu.
  const homeOf = (o: (typeof view.placeOptions)[number]) =>
    o.destination ?? names.find((n) => n && nameKey(o.name).includes(nameKey(n))) ?? names[0];
  const dests = names.map((destination) => ({
    name: destination ?? "",
    options: view.dateOptions.filter((o) => o.destination === destination),
    places: view.placeOptions.filter((o) => homeOf(o) === destination),
  }));
  const edit = {
    slug,
    title: view.trip.title,
    multi: names[0] !== null,
    dests: dests.map((d) => ({
      name: d.name,
      options: d.options.map(({ id, start, end }) => ({ id, start, end })),
      places: d.places.map(({ id, name, pricePerNightVnd, url }) => ({
        id,
        name,
        pricePerNightVnd,
        url,
      })),
    })),
  };
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <PushHeader
        backHref={`/k/${slug}`}
        title="Sửa kèo"
        subtitle="Bỏ một nơi đi, một ngày hay một chỗ ở thì lượt chọn của nó cũng mất."
      />
      <CreateTripForm
        // Next giữ form cùng state khi quay lại: kèo đã đổi (kể cả chỉ đổi tên) thì dựng lại, không thì lưu đè tên cũ, id cũ.
        key={JSON.stringify(edit)}
        minDate={todayVn()}
        edit={edit}
      />
    </main>
  );
}
