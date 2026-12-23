import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreateTripForm } from "@/components/CreateTripForm";
import { TripSkeleton } from "@/components/Skeleton";
import { todayVn } from "@/lib/trip-input";
import { getTripView } from "@/lib/view/get-trip-view";

export const metadata: Metadata = { title: "Tạo kèo · Góp Kèo" };

// S1 — màn đẩy lên, không có thanh tab. "Hôm nay" (giờ VN) tính theo từng request để lịch không cho chọn ngày đã qua.
export default function CreateTripPage({ searchParams }: PageProps<"/tao">) {
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-title font-extrabold">Rủ cả nhóm đi chơi nè!</h1>
        <p className="text-caption text-text-muted">
          Không cần đăng ký. Tạo xong gửi link vào Zalo.
        </p>
      </header>
      <Suspense fallback={<TripSkeleton label="Đang tải" />}>
        <FormWithToday searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// ?tu=<slug> (slice 08): chỉ khi máy này là thành viên kèo cũ mới điền sẵn; không thì bỏ qua, không báo gì.
async function FormWithToday({
  searchParams,
}: {
  searchParams: PageProps<"/tao">["searchParams"];
}) {
  await connection();
  const tu = (await searchParams).tu;
  const old = typeof tu === "string" ? await getTripView(tu) : null;
  const me = old?.members.find((m) => m.id === old.viewer.memberId);
  const from = me
    ? { myName: me.name, others: old!.members.filter((m) => m.id !== me.id).map((m) => m.name) }
    : undefined;
  return <CreateTripForm key={tu ? String(tu) : ""} minDate={todayVn()} from={from} />;
}
