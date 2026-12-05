"use server";

import { nameKey } from "@/lib/domain/text";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/context";
import { callRpc } from "@/lib/db/rpc";
import { ensureDevice } from "@/lib/device";
import { currentIpKey, RATE_LIMITS, toBytea } from "@/lib/rate-limit";
import { randomSlug } from "@/lib/slug";
import { CreateTripInput } from "@/lib/trip-input";

// US-01 (04-contracts §3.1). Tạo cookie nếu chưa có. Slice 02b chỉ có createTrip; slice 03 thêm sửa/chốt.
export async function createTrip(input: unknown): Promise<ActionResult<{ slug: string }>> {
  return runAction("createTrip", CreateTripInput, input, async (data) => {
    const device = await ensureDevice();
    if (!device.ok) return fail("RATE_LIMITED", undefined, { retryAfterSec: device.retryAfterSec });

    const slug = randomSlug();
    const result = await callRpc<{ trip_id: string }>("app_create_trip", {
      p_slug: slug,
      p_title: data.title,
      p_creator_name: data.creatorName,
      p_name_key: nameKey(data.creatorName),
      p_date_ranges: data.dateRanges,
      p_places: data.places,
      p_device_id: device.deviceId,
      p_ip_key_hash: toBytea(await currentIpKey("create_trip:ip")),
      p_ip_windows: RATE_LIMITS["create_trip:ip"],
    });
    if (!result.ok) {
      if (result.code === "LIMIT_REACHED") {
        return fail("LIMIT_REACHED", "Bạn đã tạo 20 kèo trong 24 giờ qua. Mai tạo tiếp nhé.");
      }
      return fail(result.code);
    }
    return ok({ slug });
  });
}
