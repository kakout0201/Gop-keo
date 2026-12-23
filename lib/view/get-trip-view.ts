import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { loadTripBundle } from "@/lib/db/load-trip";
import { getDevice } from "@/lib/device";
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
  return buildTripView(bundle, {
    viewerMemberId: link?.member_id ?? null,
    viewerLink: link,
    now: new Date(),
  });
});
