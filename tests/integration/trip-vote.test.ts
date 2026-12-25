import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { claimMember, joinAsNewMember, releaseClaim } from "@/lib/actions/members";
import { createTrip } from "@/lib/actions/trip";
import { setVote } from "@/lib/actions/votes";
import { DEVICE_COOKIE } from "@/lib/device";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { fingerprint } from "./helpers/fingerprint";
import { cookieValue, newDevice, randomIp, putCookie } from "./helpers/request";
import { asCreator, cleanupTrip, futureDate, tripByAction, type TestTrip } from "./helpers/trips";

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

const validTrip = () => ({
  title: "Vũng Tàu 2N1Đ",
  creatorName: "Hùng",
  dateRanges: [{ start: futureDate(10), end: futureDate(11) }],
  places: [],
});

describe("createTrip (US-01)", () => {
  it("I-1 ghi đủ trip, người tạo, thiết bị 'created', lựa chọn, sự kiện; đặt cookie", async () => {
    const t = track(await tripByAction(sql));
    expect(t.slug).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(t.creatorToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [member] =
      await sql`select display_name, name_key, join_order from members where id = ${t.creatorId}`;
    expect(member).toMatchObject({ display_name: "Hùng", name_key: "hung", join_order: 1 });
    const [link] =
      await sql`select claimed_via from member_devices where member_id = ${t.creatorId}`;
    expect(link.claimed_via).toBe("created");
    expect(t.dateOptionIds).toHaveLength(2);
    expect(t.placeOptionIds).toHaveLength(2);
    // Người tạo được tính là đi được mọi ngày mình đưa ra, không tự chọn chỗ ở (v1.5).
    const view = (await getTripView(t.slug))!;
    expect(view.dateOptions.map((o) => o.voterIds)).toEqual([[t.creatorId], [t.creatorId]]);
    expect(view.placeOptions.map((o) => o.voterIds)).toEqual([[], []]);
    expect(view.voteSummary).toMatchObject({ votedCount: 1, memberCount: 1 });
    expect(view.me?.dots.keo).toBe(false);
    const events = await sql`select kind from trip_events where trip_id = ${t.tripId}`;
    expect(events.map((e) => e.kind)).toEqual(["trip_created"]);
  });

  it("từ chối ngày đã qua, khoảng chồng nhau, quá 14 ngày, tên chỉ có emoji", async () => {
    const cases = [
      { ...validTrip(), dateRanges: [{ start: futureDate(-1), end: futureDate(0) }] },
      {
        ...validTrip(),
        dateRanges: [
          { start: futureDate(10), end: futureDate(12) },
          { start: futureDate(12), end: futureDate(13) },
        ],
      },
      { ...validTrip(), dateRanges: [{ start: futureDate(10), end: futureDate(24) }] },
      { ...validTrip(), creatorName: "😀" },
      { ...validTrip(), places: [{ name: "X", pricePerNightVnd: null, url: "http://x.vn" }] },
      {
        ...validTrip(),
        places: [{ name: "X", pricePerNightVnd: null, url: "javascript:alert(1)" }],
      },
    ];
    for (const input of cases) {
      newDevice();
      const result = await createTrip(input);
      expect(result.ok ? "ok" : result.error.code).toBe("VALIDATION");
    }
  });

  it("I-2 lần thứ 21 trong 24 giờ cùng thiết bị → LIMIT_REACHED (mỗi lần một IP khác)", async () => {
    newDevice();
    const first = await createTrip(validTrip());
    expect(first.ok).toBe(true);
    const token = cookieValue(DEVICE_COOKIE)!;
    const [device] = await sql<{ id: string }[]>`
      select created_by_device_id as id from trips where slug = ${first.ok ? first.data.slug : ""}`;
    // Dựng sẵn 19 kèo nữa của thiết bị này bằng SQL cho nhanh.
    const trips = await sql<
      { id: string }[]
    >`select id from trips where created_by_device_id = ${device.id}`;
    trips.forEach((t) => created.push(t.id));
    for (let i = 0; i < 19; i += 1) {
      newDevice(randomIp());
      putCookie(DEVICE_COOKIE, token);
      const r = await createTrip(validTrip());
      expect(r.ok).toBe(true);
      if (r.ok) {
        const [row] = await sql<{ id: string }[]>`select id from trips where slug = ${r.data.slug}`;
        created.push(row.id);
      }
    }
    newDevice(randomIp());
    putCookie(DEVICE_COOKIE, token);
    const over = await createTrip(validTrip());
    expect(over.ok ? "ok" : over.error.code).toBe("LIMIT_REACHED");
  });

  it("I-20 (action): 10 kèo/giờ cùng IP từ 10 máy khác nhau → lần 11 RATE_LIMITED", async () => {
    const ip = randomIp();
    for (let i = 0; i < 10; i += 1) {
      newDevice(ip);
      const r = await createTrip(validTrip());
      expect(r.ok).toBe(true);
      if (r.ok) {
        const [row] = await sql<{ id: string }[]>`select id from trips where slug = ${r.data.slug}`;
        created.push(row.id);
      }
    }
    newDevice(ip);
    const over = await createTrip(validTrip());
    expect(over.ok ? "ok" : over.error.code).toBe("RATE_LIMITED");
  });
});

describe("thành viên (US-04, PRD R1, Q5)", () => {
  it("I-3 tên đã có máy khác → NAME_IN_USE_ELSEWHERE; xác nhận → 2 máy, sự kiện member_new_device, claimed", async () => {
    const t = track(await tripByAction(sql));
    newDevice();
    const blocked = await claimMember({ slug: t.slug, memberId: t.creatorId });
    expect(blocked.ok ? "ok" : blocked.error.code).toBe("NAME_IN_USE_ELSEWHERE");
    expect(blocked.ok ? "" : blocked.error.message).toBe(
      "Tên Hùng đang được dùng trên một máy khác. Đây là bạn trên máy mới?",
    );
    const okResult = await claimMember({
      slug: t.slug,
      memberId: t.creatorId,
      confirmOtherDevice: true,
    });
    expect(okResult).toEqual({ ok: true, data: { memberId: t.creatorId, newDevice: true } });
    const links =
      await sql`select claimed_via from member_devices where member_id = ${t.creatorId} order by created_at`;
    expect(links.map((l) => l.claimed_via)).toEqual(["created", "claimed"]);
    const events = await sql`select kind from trip_events where trip_id = ${t.tripId} order by id`;
    expect(events.map((e) => e.kind)).toContain("member_new_device");
  });

  it("I-4/I-25 tên trùng sau khi bỏ dấu, dấu câu, emoji → NAME_TAKEN kèm memberId; '😀' → VALIDATION", async () => {
    const t = track(await tripByAction(sql));
    newDevice();
    const tuan = await joinAsNewMember({ slug: t.slug, displayName: "Tuấn" });
    expect(tuan.ok).toBe(true);
    for (const variant of ["tuan", "Tuấn.", "TUAN 😀", "T u a n"]) {
      newDevice();
      const r = await joinAsNewMember({ slug: t.slug, displayName: variant });
      expect(r.ok ? "ok" : r.error.code, variant).toBe("NAME_TAKEN");
      expect(r.ok ? undefined : r.error.details?.memberId).toBe(tuan.ok ? tuan.data.memberId : "");
    }
    newDevice();
    const emoji = await joinAsNewMember({ slug: t.slug, displayName: "😀" });
    expect(emoji.ok ? "ok" : emoji.error.code).toBe("VALIDATION");
  });

  it("I-4 người thứ 21 → LIMIT_REACHED 'Kèo đã đủ 20 người.'", async () => {
    const t = track(await tripByAction(sql));
    await sql`
      insert into members (trip_id, display_name, name_key, join_order)
      select ${t.tripId}, 'Người ' || g, 'nguoi' || g, g from generate_series(2, 20) g`;
    newDevice();
    const r = await joinAsNewMember({ slug: t.slug, displayName: "Khoa" });
    expect(r).toEqual({
      ok: false,
      error: { code: "LIMIT_REACHED", message: "Kèo đã đủ 20 người." },
    });
  });

  it("đổi tên: releaseClaim bỏ gắn; chưa gắn → NOT_MEMBER; chọn tên chưa có máy → không hỏi xác nhận", async () => {
    const t = track(await tripByAction(sql));
    newDevice();
    const linh = await joinAsNewMember({ slug: t.slug, displayName: "Linh" });
    expect(await releaseClaim({ slug: t.slug })).toEqual({ ok: true, data: { released: true } });
    expect((await releaseClaim({ slug: t.slug })).ok).toBe(false);
    const again = await claimMember({ slug: t.slug, memberId: linh.ok ? linh.data.memberId : "" });
    expect(again).toEqual({
      ok: true,
      data: { memberId: linh.ok ? linh.data.memberId : "", newDevice: false },
    });
  });
});

describe("setVote (US-04, I-5)", () => {
  it("chưa chọn tên → NOT_MEMBER; bật/tắt idempotent; số đã vote đúng; đã chốt → TRIP_CLOSED", async () => {
    const t = track(await tripByAction(sql));
    newDevice();
    const notMember = await setVote({
      slug: t.slug,
      kind: "date",
      optionId: t.dateOptionIds[0],
      on: true,
    });
    expect(notMember.ok ? "ok" : notMember.error.code).toBe("NOT_MEMBER");
    asCreator(t);
    const on = await setVote({
      slug: t.slug,
      kind: "date",
      optionId: t.dateOptionIds[0],
      on: true,
    });
    expect(on).toEqual({ ok: true, data: { votedCount: 1, memberCount: 1 } });
    expect(
      (await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[0], on: true })).ok,
    ).toBe(true);
    await setVote({ slug: t.slug, kind: "place", optionId: t.placeOptionIds[1], on: true });
    await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[1], on: false });
    const view = await getTripView(t.slug);
    expect(view!.dateOptions[0]).toMatchObject({ voterIds: [t.creatorId], leading: true });
    expect(view!.dateOptions[1]).toMatchObject({ voterIds: [], leading: false });
    expect(view!.voteSummary).toEqual({ votedCount: 1, memberCount: 1, notVotedIds: [] });
    expect(view!.me?.dots.keo).toBe(false);
    const off = await setVote({
      slug: t.slug,
      kind: "date",
      optionId: t.dateOptionIds[0],
      on: false,
    });
    expect(off.ok).toBe(true);
    await sql`update trips set status = 'closed', closed_date_option_id = ${t.dateOptionIds[0]}, closed_at = now() where id = ${t.tripId}`;
    const closed = await setVote({
      slug: t.slug,
      kind: "date",
      optionId: t.dateOptionIds[0],
      on: true,
    });
    expect(closed.ok ? "ok" : closed.error.code).toBe("TRIP_CLOSED");
  });

  it("chấm đỏ tab Kèo khi đã chọn tên mà chưa vote; mọi ngày bằng phiếu thì không gắn '★ Đang dẫn'", async () => {
    const t = track(await tripByAction(sql));
    newDevice();
    expect((await joinAsNewMember({ slug: t.slug, displayName: "Linh" })).ok).toBe(true);
    const leading = async () => (await getTripView(t.slug))!.dateOptions.map((o) => o.leading);
    expect((await getTripView(t.slug))!.me?.dots.keo).toBe(true);
    expect(await leading()).toEqual([false, false]);
    await setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[0], on: true });
    expect((await getTripView(t.slug))!.me?.dots.keo).toBe(false);
    expect(await leading()).toEqual([true, false]);
  });
});

describe("I-11 IDOR — id của kèo khác", () => {
  it("claimMember và setVote với id thuộc kèo B trên slug kèo A → TRIP_NOT_FOUND, DB không đổi", async () => {
    const a = track(await tripByAction(sql));
    const b = track(await tripByAction(sql, { creatorName: "Khoa" }));
    newDevice();
    const claim = await claimMember({
      slug: a.slug,
      memberId: b.creatorId,
      confirmOtherDevice: true,
    });
    expect(claim.ok ? "ok" : claim.error.code).toBe("TRIP_NOT_FOUND");
    asCreator(a);
    const before = [await fingerprint(sql, a.tripId), await fingerprint(sql, b.tripId)];
    const vote = await setVote({
      slug: a.slug,
      kind: "date",
      optionId: b.dateOptionIds[0],
      on: true,
    });
    expect(vote).toMatchObject({
      error: {
        code: "TRIP_NOT_FOUND",
        message: "Lựa chọn này vừa được đổi. Đã tải lại bảng mới.", // kèo vẫn còn, chỉ lựa chọn bị bỏ
      },
    });
    expect([await fingerprint(sql, a.tripId), await fingerprint(sql, b.tripId)]).toEqual(before);
  });
});
