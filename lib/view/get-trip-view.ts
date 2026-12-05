import "server-only";
import { cache } from "react";
import { loadTripBundle } from "@/lib/db/load-trip";
import { getDevice } from "@/lib/device";
import { Slug } from "@/lib/schemas";
import { buildTripView } from "@/lib/view/build-trip-view";
import type { TripView } from "@/lib/view/types";

// Trang kèo cho người đang xem. cache(): layout và page trong cùng một request chỉ đọc DB một lần.
export const getTripView = cache(async (slug: string): Promise<TripView | null> => {
  if (!Slug.safeParse(slug).success) return null;
  const bundle = await loadTripBundle(slug);
  if (!bundle) return null;
  const device = await getDevice();
  const link = device
    ? (bundle.memberDevices.find((d) => d.device_id === device.id) ?? null)
    : null;
  return buildTripView(bundle, {
    viewerMemberId: link?.member_id ?? null,
    viewerLink: link,
    now: new Date(),
  });
});
