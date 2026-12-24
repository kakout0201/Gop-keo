import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeTrip, createTrip, updateTrip } from "@/lib/actions/trip";
import { setVote } from "@/lib/actions/votes";
import { DEVICE_COOKIE } from "@/lib/device";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { fingerprint } from "./helpers/fingerprint";
import { cookieValue, newDevice } from "./helpers/request";
import { asCreator, cleanupTrip, futureDate, tripByAction } from "./helpers/trips";

// US-33 (PRD R2): mỗi lựa chọn là một nơi đi kèm ngày; hai nơi được trùng ngày; đổi tên nơi thì giữ phiếu.
let sql: Sql;
const created: string[] = [];

beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});

const at = (destination: string | null, from: number, to = from + 1) => ({
  destination,
  start: futureDate(from),
  end: futureDate(to),
});
const place = {
  name: "KS Bãi Sau",
  destination: "Vũng Tàu",
  pricePerNightVnd: null,
  url: null,
};

async function multiTrip() {
  newDevice();
  const r = await createTrip({
    title: "Đi chơi Tết",
    creatorName: "Hùng",
    dateRanges: [at("Vũng Tàu", 10), at("Đà Lạt", 10), at("Đà Nẵng", 15, 19)],
    places: [place],
  });
  if (!r.ok) throw new Error(r.error.code);
  const { slug } = r.data;
  const view = (await getTripView(slug))!;
  const [{ id: tripId }] = await sql<{ id: string }[]>`select id from trips where slug = ${slug}`;
  created.push(tripId);
  const idOf = (name: string) => view.dateOptions.find((o) => o.destination === name)!.id;
  return { slug, tripId, idOf, token: cookieValue(DEVICE_COOKIE)! };
}
const shown = async (slug: string) =>
  (await getTripView(slug))!.dateOptions.map((o) => [o.destination, o.start, o.voterIds.length]);

describe("chọn nơi đi kèm ngày (US-33)", () => {
  it("hai nơi trùng ngày: hai lựa chọn riêng, đúng thứ tự nhập; người tạo được tính đã chọn; phiếu tính riêng", async () => {
    const t = await multiTrip();
    await setVote({ slug: t.slug, kind: "date", optionId: t.idOf("Đà Lạt"), on: false });
    expect(await shown(t.slug)).toEqual([
      ["Vũng Tàu", futureDate(10), 1],
      ["Đà Lạt", futureDate(10), 0],
      ["Đà Nẵng", futureDate(15), 1],
    ]);
  });

  it("sửa kèo: đổi chéo tên hai nơi cùng ngày vẫn giữ phiếu theo id; bỏ một nơi thì phiếu của nó mất", async () => {
    const t = await multiTrip();
    await setVote({ slug: t.slug, kind: "date", optionId: t.idOf("Vũng Tàu"), on: false });
    const r = await updateTrip({
      slug: t.slug,
      title: "Đi chơi Tết",
      dateRanges: [
        { ...at("Vũng Tàu", 10), id: t.idOf("Đà Lạt") },
        { ...at("Đà Lạt", 10), id: t.idOf("Vũng Tàu") },
        at("Nha Trang", 10),
      ],
      places: [],
    });
    expect(r).toEqual({ ok: true, data: { ok: true } });
    expect(await shown(t.slug)).toEqual([
      ["Vũng Tàu", futureDate(10), 1],
      ["Đà Lạt", futureDate(10), 0],
      ["Nha Trang", futureDate(10), 0],
    ]);
  });

  it("kèo chỉ chọn ngày đổi sang nhiều nơi: phiếu cũ theo nơi đầu; đổi ngược lại cũng giữ", async () => {
    const t = await tripByAction(sql, { places: 0 });
    created.push(t.tripId);
    asCreator(t);
    await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[0], on: true });
    const save = (dateRanges: object[]) =>
      updateTrip({ slug: t.slug, title: "x", dateRanges, places: [] });
    const first = { ...at("Vũng Tàu", 10), id: t.dateOptionIds[0] };
    expect((await save([first, at("Đà Lạt", 10)])).ok).toBe(true);
    expect(await shown(t.slug)).toEqual([
      ["Vũng Tàu", futureDate(10), 1],
      ["Đà Lạt", futureDate(10), 0],
    ]);
    expect((await save([{ ...first, destination: null }])).ok).toBe(true);
    expect(await shown(t.slug)).toEqual([[null, futureDate(10), 1]]);
  });

  it("id lựa chọn của kèo khác → TRIP_NOT_FOUND, DB hai kèo không đổi", async () => {
    const other = await multiTrip();
    const t = await multiTrip();
    const before = [await fingerprint(sql, t.tripId), await fingerprint(sql, other.tripId)];
    const r = await updateTrip({
      slug: t.slug,
      title: "x",
      dateRanges: [{ ...at("Đà Lạt", 10), id: other.idOf("Đà Lạt") }],
      places: [],
    });
    expect(r.ok ? "ok" : r.error.code).toBe("TRIP_NOT_FOUND");
    expect([await fingerprint(sql, t.tripId), await fingerprint(sql, other.tripId)]).toEqual(
      before,
    );
  });

  it("không dời phiếu sang ngày khác bằng id → từ chối, DB không đổi", async () => {
    const t = await multiTrip();
    const before = await fingerprint(sql, t.tripId);
    const r = await updateTrip({
      slug: t.slug,
      title: "x",
      dateRanges: [{ ...at("Đà Lạt", 12), id: t.idOf("Đà Lạt") }],
      places: [],
    });
    expect(r.ok ? "ok" : r.error.code).toBe("TRIP_NOT_FOUND");
    expect(await fingerprint(sql, t.tripId)).toBe(before);
  });

  it("chốt một nơi: được để trống chỗ ở dù kèo có chỗ ở; thẻ ghim có nơi đi", async () => {
    const t = await multiTrip();
    const r = await closeTrip({
      slug: t.slug,
      dateOptionId: t.idOf("Đà Lạt"),
      placeOptionId: null,
    });
    expect(r).toEqual({ ok: true, data: { ok: true } });
    const view = (await getTripView(t.slug))!;
    expect(view.trip.closed).toMatchObject({ dateOptionId: t.idOf("Đà Lạt"), placeOptionId: null });
  });

  it("dữ liệu do bản code cũ gửi (không có destination, id) vẫn lưu và giữ phiếu", async () => {
    const t = await tripByAction(sql, { places: 0 });
    created.push(t.tripId);
    asCreator(t);
    await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[0], on: true });
    const [{ device_id }] = await sql<{ device_id: string }[]>`
      select device_id from member_devices where trip_id = ${t.tripId}`;
    const [{ r }] = await sql<{ r: { ok: boolean } }[]>`
      select app_update_trip(${t.tripId}, ${device_id}, 'x',
        ${sql.json([{ start: futureDate(10), end: futureDate(12) }])}, '[]'::jsonb) as r`;
    expect(r.ok).toBe(true);
    expect(await shown(t.slug)).toEqual([[null, futureDate(10), 1]]);
  });
});
