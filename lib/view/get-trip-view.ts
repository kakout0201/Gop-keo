import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { lastNameOnDevice } from "@/lib/db/device-name";
import { loadTripBundle } from "@/lib/db/load-trip";
import { getDevice } from "@/lib/device";
import { nameKey } from "@/lib/domain/text";
import { Slug } from "@/lib/schemas";
import { buildTripView } from "@/lib/view/build-trip-view";
import type { TripView } from "@/lib/view/types";

// Trang kèo cho người đang xem. cache(): layout và page trong cùng một request chỉ đọc DB một lần.
export const getTripView = cache(async (slug: string): Promise<TripView | null> => {
  await connection(); // dữ liệu theo request (cookie, giờ hiện tại), không prerender
  if (!Slug.safeParse(slug).success) return null;
  const [bundle, device] = await Promise.all([loadTripBundle(slug), getDevice()]);
  if (!bundle) return null;
  const link = device
    ? (bundle.memberDevices.find((d) => d.device_id === device.id) ?? null)
    : null;
  const view = buildTripView(bundle, {
    viewerMemberId: link?.member_id ?? null,
    viewerLink: link,
    now: new Date(),
  });
  if (device && !link) {
    const name = await lastNameOnDevice(device.id);
    // Tên đã có người dùng ở kèo này (vd. vừa bấm "đổi") thì không gợi ý, tránh dẫn tới "Bạn là X này à?".
    if (name && !view.members.some((m) => nameKey(m.name) === nameKey(name)))
      view.viewer.suggestedName = name;
  }
  return view;
});
