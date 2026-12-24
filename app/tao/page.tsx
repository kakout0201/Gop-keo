import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreateTripForm } from "@/components/CreateTripForm";
import { PushHeader } from "@/components/PushHeader";
import { TripSkeleton } from "@/components/Skeleton";
import { lastNameOnDevice } from "@/lib/db/device-name";
import { getDevice } from "@/lib/device";
import { todayVn } from "@/lib/trip-input";
import { getTripView } from "@/lib/view/get-trip-view";

export const metadata: Metadata = { title: "Tạo chuyến đi · Góp Kèo" };

// S1 — màn đẩy lên, không có thanh tab. "Hôm nay" (giờ VN) tính theo từng request để lịch không cho chọn ngày đã qua.
export default function CreateTripPage({ searchParams }: PageProps<"/tao">) {
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <PushHeader
        backHref="/"
        title="Tạo chuyến đi"
        subtitle="Đưa ra vài ngày cho cả nhóm chọn, hoặc ghi luôn ngày đã hẹn."
      />
      <Suspense fallback={<TripSkeleton label="Đang tải" />}>
        <FormWithToday searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// ?tu=<slug> (R13): chỉ khi máy này là thành viên kèo cũ mới đưa tên nhóm cũ ra; không thì bỏ qua, không báo gì.
async function FormWithToday({
  searchParams,
}: {
  searchParams: PageProps<"/tao">["searchParams"];
}) {
  await connection();
  const tu = (await searchParams).tu;
  const old = typeof tu === "string" ? await getTripView(tu) : null;
  const me = old?.members.find((m) => m.id === old.viewer.memberId);
  const device = me ? null : await getDevice();
  return (
    <CreateTripForm
      key={tu ? String(tu) : ""}
      minDate={todayVn()}
      myName={me?.name ?? (device ? ((await lastNameOnDevice(device.id)) ?? "") : "")}
      oldGroup={me ? old!.members.filter((m) => m.id !== me.id).map((m) => m.name) : []}
    />
  );
}
