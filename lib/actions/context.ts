import "server-only";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { getDevice } from "@/lib/device";
import { fail, type ActionResult } from "@/lib/actions/result";

// Thứ tự kiểm trong mọi action có slug (04-contracts §1):
// 1. Zod → VALIDATION   2. Kèo theo slug → TRIP_NOT_FOUND   3. Cookie → thiết bị → thành viên của kèo
// 4. Id trong input phải thuộc kèo (do hàm SQL kiểm, lỗi → TRIP_NOT_FOUND)   5. Quyền (lib/domain/permissions)
// 6. Gọi một hàm SQL app_* rồi revalidatePath.

export type TripContext = {
  trip: { id: string; slug: string; status: "voting" | "closed"; creatorMemberId: string };
  deviceId: string | null;
  memberId: string | null; // null = thiết bị chưa chọn tên trong kèo này
};

export async function loadTripContext(slug: string): Promise<TripContext | null> {
  const { data: trip, error } = await db()
    .from("trips")
    .select("id, slug, status, creator_member_id")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!trip) return null;

  const device = await getDevice();
  let memberId: string | null = null;
  if (device) {
    const { data: link, error: linkError } = await db()
      .from("member_devices")
      .select("member_id")
      .eq("trip_id", trip.id)
      .eq("device_id", device.id)
      .maybeSingle();
    if (linkError) throw linkError;
    memberId = (link?.member_id as string | undefined) ?? null;
  }
  return {
    trip: {
      id: trip.id as string,
      slug: trip.slug as string,
      status: trip.status as "voting" | "closed",
      creatorMemberId: trip.creator_member_id as string,
    },
    deviceId: device?.id ?? null,
    memberId,
  };
}

// Bọc một action: parse Zod, bắt lỗi bất ngờ thành INTERNAL (chỉ log mã lỗi, không log dữ liệu).
export async function runAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  input: unknown,
  handler: (parsed: z.output<S>) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION", undefined, { fieldErrors: z.flattenError(parsed.error).fieldErrors });
  }
  try {
    return await handler(parsed.data);
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : error instanceof Error
          ? error.name
          : "unknown";
    console.error(`action ${name}: lỗi bất ngờ`, code);
    return fail("INTERNAL");
  }
}
