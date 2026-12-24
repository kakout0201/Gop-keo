import { createTrip } from "@/lib/actions/trip";
import { DEVICE_COOKIE } from "@/lib/device";
import type { Sql } from "./db";
import { cookieValue, newDevice, putCookie } from "./request";

// Ngày tương lai theo giờ VN, để form tạo kèo không bị "ngày đã qua".
export function futureDate(daysAhead: number): string {
  return new Date(Date.now() + 7 * 3_600_000 + daysAhead * 86_400_000).toISOString().slice(0, 10);
}

export type TestTrip = {
  slug: string;
  tripId: string;
  creatorId: string;
  creatorToken: string;
  dateOptionIds: string[];
  placeOptionIds: string[];
};

// Tạo kèo qua đúng Server Action, từ một "máy" mới. Sau khi gọi, request giả đang là máy người tạo.
export async function tripByAction(
  sql: Sql,
  opts: { title?: string; creatorName?: string; places?: number } = {},
): Promise<TestTrip> {
  newDevice();
  const result = await createTrip({
    title: opts.title ?? "Vũng Tàu 2N1Đ",
    creatorName: opts.creatorName ?? "Hùng",
    dateRanges: [
      { start: futureDate(10), end: futureDate(11) },
      { start: futureDate(17), end: futureDate(18) },
    ],
    places: Array.from({ length: opts.places ?? 2 }, (_, i) => ({
      name: i === 0 ? "Homestay Biển Xanh" : `Chỗ ${i + 1}`,
      pricePerNightVnd: 2_800_000,
      url: null,
    })),
  });
  if (!result.ok) throw new Error(`createTrip lỗi: ${result.error.code}`);
  const [trip] = await sql<{ id: string; creator_member_id: string }[]>`
    select id, creator_member_id from trips where slug = ${result.data.slug}`;
  const dates = await sql<
    { id: string }[]
  >`select id from date_options where trip_id = ${trip.id} order by start_date`;
  const places = await sql<
    { id: string }[]
  >`select id from place_options where trip_id = ${trip.id} order by position`;
  return {
    slug: result.data.slug,
    tripId: trip.id,
    creatorId: trip.creator_member_id,
    creatorToken: cookieValue(DEVICE_COOKIE)!,
    dateOptionIds: dates.map((d) => d.id),
    placeOptionIds: places.map((p) => p.id),
  };
}

export function asCreator(trip: TestTrip): void {
  newDevice();
  putCookie(DEVICE_COOKIE, trip.creatorToken);
}

// Chốt thẳng trong DB (không thêm hoạt động "chốt kèo"): khoản chi đầu tiên chỉ ghi được khi đã chốt (R2).
export async function closeInDb(sql: Sql, trip: TestTrip): Promise<void> {
  await sql`
    update trips set status = 'closed', closed_at = now(),
      closed_date_option_id = ${trip.dateOptionIds[0]}, closed_place_option_id = ${trip.placeOptionIds[0] ?? null}
    where id = ${trip.tripId}`;
}

export async function reopenInDb(sql: Sql, tripId: string): Promise<void> {
  await sql`
    update trips set status = 'voting', closed_at = null, closed_date_option_id = null, closed_place_option_id = null
    where id = ${tripId}`;
}

export async function cleanupTrip(sql: Sql, tripId: string): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`delete from trip_events where trip_id = ${tripId}`;
    await tx`delete from payments where trip_id = ${tripId}`;
    await tx`delete from expenses where trip_id = ${tripId}`;
    await tx`delete from trips where id = ${tripId}`;
  });
}
