import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { joinAsNewMember } from "@/lib/actions/members";
import { closeTrip, reopenVoting, updateTrip } from "@/lib/actions/trip";
import { setVote } from "@/lib/actions/votes";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { asCreator, cleanupTrip, futureDate, tripByAction, type TestTrip } from "./helpers/trips";

// Slice 03 — chốt kèo, mở lại vote, sửa kèo (US-06, US-07, US-08; 04-contracts §3.1; PRD R2, R9).
let sql: Sql;
const created: string[] = [];
const track = (t: TestTrip) => (created.push(t.tripId), t);

beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});
beforeEach(() => newDevice());

const status = async (tripId: string) =>
  (
    await sql<
      {
        status: string;
        closed_date_option_id: string | null;
        closed_place_option_id: string | null;
        closed_at: Date | null;
      }[]
    >`select status, closed_date_option_id, closed_place_option_id, closed_at from trips where id = ${tripId}`
  )[0];

const events = async (tripId: string) =>
  (
    await sql<
      { kind: string }[]
    >`select kind from trip_events where trip_id = ${tripId} order by id`
  ).map((e) => e.kind);

// Thành viên thường "Linh" trên một máy mới; sau khi gọi, request giả là máy của Linh.
async function asMember(t: TestTrip, name = "Linh") {
  newDevice();
  const r = await joinAsNewMember({ slug: t.slug, displayName: name });
  if (!r.ok) throw new Error(r.error.code);
  return r.data.memberId;
}

describe("closeTrip (US-06, I-6)", () => {
  it("người tạo chốt → status closed, lưu ngày/chỗ, sự kiện trip_closed; setVote sau đó → TRIP_CLOSED", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    const r = await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateOptionIds[1],
      placeOptionId: t.placeOptionIds[0],
    });
    expect(r).toEqual({ ok: true, data: { ok: true } });
    const s = await status(t.tripId);
    expect(s).toMatchObject({
      status: "closed",
      closed_date_option_id: t.dateOptionIds[1],
      closed_place_option_id: t.placeOptionIds[0],
    });
    expect(s.closed_at).not.toBeNull();
    expect(await events(t.tripId)).toContain("trip_closed");

    const vote = await setVote({
      slug: t.slug,
      kind: "date",
      optionId: t.dateOptionIds[0],
      on: true,
    });
    expect(vote.ok ? "ok" : vote.error.code).toBe("TRIP_CLOSED");

    const view = await getTripView(t.slug);
    expect(view?.trip.closed).toMatchObject({
      dateOptionId: t.dateOptionIds[1],
      placeOptionId: t.placeOptionIds[0],
    });
  });

  it("I-6 không phải người tạo → FORBIDDEN, DB không đổi", async () => {
    const t = track(await tripByAction(sql));
    await asMember(t);
    const before = await fingerprint(sql, t.tripId);
    const r = await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateOptionIds[0],
      placeOptionId: t.placeOptionIds[0],
    });
    expect(r.ok ? "ok" : r.error.code).toBe("FORBIDDEN");
    expect(await fingerprint(sql, t.tripId)).toBe(before);
  });

  it("I-6 thiếu chỗ khi kèo có chỗ → VALIDATION; kèo không có chỗ → chốt chỉ với ngày", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    const r = await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateOptionIds[0],
      placeOptionId: null,
    });
    expect(r.ok ? "ok" : r.error.code).toBe("VALIDATION");
    expect((await status(t.tripId)).status).toBe("voting");

    const noPlace = track(await tripByAction(sql, { places: 0 }));
    asCreator(noPlace);
    const ok = await closeTrip({
      slug: noPlace.slug,
      dateOptionId: noPlace.dateOptionIds[0],
      placeOptionId: null,
    });
    expect(ok.ok).toBe(true);
    expect((await status(noPlace.tripId)).closed_place_option_id).toBeNull();
  });

  it("chốt lần hai khi đã chốt → TRIP_CLOSED; chưa chọn tên → NOT_MEMBER", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    const input = {
      slug: t.slug,
      dateOptionId: t.dateOptionIds[0],
      placeOptionId: t.placeOptionIds[0],
    };
    expect((await closeTrip(input)).ok).toBe(true);
    const again = await closeTrip({ ...input, dateOptionId: t.dateOptionIds[1] });
    expect(again.ok ? "ok" : again.error.code).toBe("TRIP_CLOSED");
    expect((await status(t.tripId)).closed_date_option_id).toBe(t.dateOptionIds[0]);

    newDevice();
    const outsider = await closeTrip(input);
    expect(outsider.ok ? "ok" : outsider.error.code).toBe("NOT_MEMBER");
  });
});

describe("reopenVoting (US-07, AC-07.1)", () => {
  it("mở lại → voting, gỡ ngày/chỗ đã chốt, phiếu cũ còn nguyên, vote tiếp được; sự kiện trip_reopened", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[1], on: false });
    await setVote({ slug: t.slug, kind: "place", optionId: t.placeOptionIds[1], on: true });
    await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateOptionIds[0],
      placeOptionId: t.placeOptionIds[1],
    });

    const r = await reopenVoting({ slug: t.slug });
    expect(r).toEqual({ ok: true, data: { ok: true } });
    expect(await status(t.tripId)).toEqual({
      status: "voting",
      closed_date_option_id: null,
      closed_place_option_id: null,
      closed_at: null,
    });
    const [{ n }] = await sql<
      { n: number }[]
    >`select (select count(*) from date_votes where trip_id = ${t.tripId}) + (select count(*) from place_votes where trip_id = ${t.tripId}) as n`;
    expect(Number(n)).toBe(2);
    expect(await events(t.tripId)).toEqual(
      expect.arrayContaining(["trip_closed", "trip_reopened"]),
    );
    const vote = await setVote({
      slug: t.slug,
      kind: "date",
      optionId: t.dateOptionIds[1],
      on: true,
    });
    expect(vote.ok).toBe(true);
    expect((await getTripView(t.slug))?.trip.closed).toBeUndefined();
  });

  it("thành viên thường → FORBIDDEN; chưa chọn tên → NOT_MEMBER; DB không đổi", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateOptionIds[0],
      placeOptionId: t.placeOptionIds[0],
    });
    await asMember(t);
    const before = await fingerprint(sql, t.tripId);
    const r = await reopenVoting({ slug: t.slug });
    expect(r.ok ? "ok" : r.error.code).toBe("FORBIDDEN");
    newDevice();
    const n = await reopenVoting({ slug: t.slug });
    expect(n.ok ? "ok" : n.error.code).toBe("NOT_MEMBER");
    expect(await fingerprint(sql, t.tripId)).toBe(before);
  });

  it("kèo đang vote (bấm hai lần) → ok, không ghi gì thêm", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    const before = await fingerprint(sql, t.tripId);
    const r = await reopenVoting({ slug: t.slug });
    expect(r.ok).toBe(true);
    expect(await fingerprint(sql, t.tripId)).toBe(before);
  });
});

describe("updateTrip (US-08, AC-08.1)", () => {
  const dates = async (tripId: string) =>
    sql<
      { id: string; start_date: string; end_date: string }[]
    >`select id, to_char(start_date, 'YYYY-MM-DD') as start_date, to_char(end_date, 'YYYY-MM-DD') as end_date
        from date_options where trip_id = ${tripId} order by start_date`;
  const places = async (tripId: string) =>
    sql<
      { id: string; name: string; position: number; price_per_night_vnd: string | null }[]
    >`select id, name, position, price_per_night_vnd from place_options where trip_id = ${tripId} order by position`;

  it("bỏ một lựa chọn ngày → lựa chọn và phiếu của nó mất; lựa chọn khác giữ id và phiếu; đổi ngày kết thúc giữ phiếu", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[0], on: true });
    await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[1], on: true });
    const r = await updateTrip({
      slug: t.slug,
      title: "Vũng Tàu 3N2Đ",
      dateRanges: [
        { start: futureDate(10), end: futureDate(12) }, // giữ start → giữ lựa chọn, đổi ngày kết thúc
        { start: futureDate(24), end: futureDate(25) }, // mới
      ],
      places: [
        {
          id: t.placeOptionIds[0],
          name: "Homestay Biển Xanh",
          pricePerNightVnd: 2_500_000,
          url: null,
        },
        { id: t.placeOptionIds[1], name: "Chỗ 2", pricePerNightVnd: 2_800_000, url: null },
      ],
    });
    expect(r).toEqual({ ok: true, data: { ok: true } });
    const ds = await dates(t.tripId);
    expect(ds.map((d) => [d.start_date, d.end_date])).toEqual([
      [futureDate(10), futureDate(12)],
      [futureDate(24), futureDate(25)],
    ]);
    expect(ds[0].id).toBe(t.dateOptionIds[0]);
    const votes = await sql<
      { date_option_id: string }[]
    >`select date_option_id from date_votes where trip_id = ${t.tripId}`;
    expect(votes.map((v) => v.date_option_id)).toEqual([t.dateOptionIds[0]]);
    const [trip] = await sql<{ title: string }[]>`select title from trips where id = ${t.tripId}`;
    expect(trip.title).toBe("Vũng Tàu 3N2Đ");
    expect((await places(t.tripId))[0].price_per_night_vnd).toBe("2500000");
    expect(await events(t.tripId)).toContain("trip_updated");
  });

  it("bỏ chỗ đầu, thêm chỗ mới → phiếu chỗ bị bỏ mất, chỗ còn lại giữ id và phiếu, vị trí liền 1..n", async () => {
    const t = track(await tripByAction(sql, { places: 3 }));
    asCreator(t);
    await setVote({ slug: t.slug, kind: "place", optionId: t.placeOptionIds[0], on: true });
    await setVote({ slug: t.slug, kind: "place", optionId: t.placeOptionIds[2], on: true });
    const r = await updateTrip({
      slug: t.slug,
      title: "Vũng Tàu 2N1Đ",
      dateRanges: [
        { start: futureDate(10), end: futureDate(11) },
        { start: futureDate(17), end: futureDate(18) },
      ],
      places: [
        { id: t.placeOptionIds[1], name: "Chỗ 2", pricePerNightVnd: null, url: null },
        { id: t.placeOptionIds[2], name: "Chỗ 3", pricePerNightVnd: null, url: null },
        { name: "Villa Bãi Sau", pricePerNightVnd: 3_500_000, url: "https://example.com/villa" },
      ],
    });
    expect(r.ok).toBe(true);
    const ps = await places(t.tripId);
    expect(ps.map((p) => [p.name, p.position])).toEqual([
      ["Chỗ 2", 1],
      ["Chỗ 3", 2],
      ["Villa Bãi Sau", 3],
    ]);
    expect(ps[1].id).toBe(t.placeOptionIds[2]);
    const votes = await sql<
      { place_option_id: string }[]
    >`select place_option_id from place_votes where trip_id = ${t.tripId}`;
    expect(votes.map((v) => v.place_option_id)).toEqual([t.placeOptionIds[2]]);
  });

  it("thành viên thường → FORBIDDEN; người tạo khi đã chốt → TRIP_CLOSED; DB không đổi", async () => {
    const t = track(await tripByAction(sql));
    const input = {
      slug: t.slug,
      title: "Đổi tên",
      dateRanges: [{ start: futureDate(10), end: futureDate(11) }],
      places: [],
    };
    await asMember(t);
    let before = await fingerprint(sql, t.tripId);
    const k = await updateTrip(input);
    expect(k.ok ? "ok" : k.error.code).toBe("FORBIDDEN");
    expect(await fingerprint(sql, t.tripId)).toBe(before);

    asCreator(t);
    await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateOptionIds[0],
      placeOptionId: t.placeOptionIds[0],
    });
    before = await fingerprint(sql, t.tripId);
    const c = await updateTrip(input);
    expect(c.ok ? "ok" : c.error.code).toBe("TRIP_CLOSED");
    expect(await fingerprint(sql, t.tripId)).toBe(before);
  });

  it("thêm ngày đã qua, khoảng chồng nhau, quá 6 chỗ → VALIDATION", async () => {
    const t = track(await tripByAction(sql));
    asCreator(t);
    const base = { slug: t.slug, title: "x", places: [] };
    const past = await updateTrip({
      ...base,
      dateRanges: [
        { start: futureDate(10), end: futureDate(11) },
        { start: futureDate(-3), end: futureDate(-2) },
      ],
    });
    expect(past.ok ? "ok" : past.error.code).toBe("VALIDATION");
    const overlap = await updateTrip({
      ...base,
      dateRanges: [
        { start: futureDate(10), end: futureDate(12) },
        { start: futureDate(11), end: futureDate(13) },
      ],
    });
    expect(overlap.ok ? "ok" : overlap.error.code).toBe("VALIDATION");
    const tooMany = await updateTrip({
      ...base,
      dateRanges: [{ start: futureDate(10), end: futureDate(11) }],
      places: Array.from({ length: 7 }, (_, i) => ({
        name: `C${i}`,
        pricePerNightVnd: null,
        url: null,
      })),
    });
    expect(tooMany.ok ? "ok" : tooMany.error.code).toBe("VALIDATION");
  });
});

describe("app_update_trip kiểm lại trong SQL (không qua Zod)", () => {
  it("khoảng ngày chồng nhau gửi thẳng vào hàm → VALIDATION, DB không đổi", async () => {
    const t = track(await tripByAction(sql));
    const [{ device_id }] = await sql<
      { device_id: string }[]
    >`select device_id from member_devices where member_id = ${t.creatorId}`;
    const before = await fingerprint(sql, t.tripId);
    const ranges = [
      { start: futureDate(10), end: futureDate(12) },
      { start: futureDate(11), end: futureDate(11) },
    ];
    const [{ r }] = await sql<{ r: { ok: boolean; code?: string } }[]>`
      select app_update_trip(${t.tripId}, ${device_id}, 'x', ${sql.json(ranges)}, ${sql.json([])}) as r`;
    expect(r).toEqual({ ok: false, code: "VALIDATION", reason: "OVERLAP" });
    expect(await fingerprint(sql, t.tripId)).toBe(before);
  });
});

describe("I-11 IDOR — id của kèo khác (slice 03)", () => {
  it("closeTrip/updateTrip với id lựa chọn thuộc kèo B trên slug kèo A → TRIP_NOT_FOUND, DB không đổi", async () => {
    const b = track(await tripByAction(sql, { creatorName: "Bình" }));
    const a = track(await tripByAction(sql));
    asCreator(a);
    const before = await fingerprint(sql, a.tripId);
    const date = await closeTrip({
      slug: a.slug,
      dateOptionId: b.dateOptionIds[0],
      placeOptionId: a.placeOptionIds[0],
    });
    expect(date.ok ? "ok" : date.error.code).toBe("TRIP_NOT_FOUND");
    const place = await closeTrip({
      slug: a.slug,
      dateOptionId: a.dateOptionIds[0],
      placeOptionId: b.placeOptionIds[0],
    });
    expect(place.ok ? "ok" : place.error.code).toBe("TRIP_NOT_FOUND");
    const upd = await updateTrip({
      slug: a.slug,
      title: "x",
      dateRanges: [{ start: futureDate(10), end: futureDate(11) }],
      places: [
        { id: b.placeOptionIds[0], name: "Lấy chỗ kèo B", pricePerNightVnd: null, url: null },
      ],
    });
    expect(upd.ok ? "ok" : upd.error.code).toBe("TRIP_NOT_FOUND");
    expect(await fingerprint(sql, a.tripId)).toBe(before);
    const [bPlace] = await sql<
      { name: string }[]
    >`select name from place_options where id = ${b.placeOptionIds[0]}`;
    expect(bPlace.name).toBe("Homestay Biển Xanh");
  });
});
