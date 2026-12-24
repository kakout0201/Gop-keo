import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { savePayoutAccount } from "@/lib/actions/accounts";
import { createExpense } from "@/lib/actions/expenses";
import { claimMember, releaseClaim } from "@/lib/actions/members";
import { closeTrip, createTrip, reopenVoting, updateTrip } from "@/lib/actions/trip";
import { setVote } from "@/lib/actions/votes";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { cleanupTrip, futureDate } from "./helpers/trips";

// v1.5 (US-33, US-36, R13): chỗ ở theo nơi đi, tạo kèo đã chốt, chép tên nhóm cũ, tương thích với code cũ.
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
const stay = (name: string, destination: string | null) => ({
  name,
  destination,
  pricePerNightVnd: null,
  url: null,
});
const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? "ok" : r.error!.code);

async function make(input: object) {
  newDevice();
  const r = await createTrip({
    title: "Đi chơi Tết",
    creatorName: "Hùng",
    dateRanges: [at(null, 10)],
    places: [],
    ...input,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  const [{ id }] = await sql<{ id: string }[]>`select id from trips where slug = ${r.data.slug}`;
  created.push(id);
  return { slug: r.data.slug, tripId: id, view: (await getTripView(r.data.slug))! };
}
const twoPlaces = async () => {
  const t = await make({
    dateRanges: [at("Vũng Tàu", 10), at("Đà Lạt", 5), at("Vũng Tàu", 3)],
    places: [stay("KS Bãi Sau", "Vũng Tàu"), stay("KS Ngàn Sao", "Đà Lạt")],
  });
  const dateId = (name: string) => t.view.dateOptions.find((o) => o.destination === name)!.id;
  const placeId = (name: string) => t.view.placeOptions.find((o) => o.name === name)!.id;
  return { ...t, dateId, placeId };
};

describe("I-56 chỗ ở theo nơi đi", () => {
  it("nơi đi đúng thứ tự nhập, trong một nơi thì ngày sớm trước; chỗ ở nhớ nơi của nó", async () => {
    const { view } = await twoPlaces();
    expect(view.dateOptions.map((o) => [o.destination, o.start])).toEqual([
      ["Vũng Tàu", futureDate(3)],
      ["Vũng Tàu", futureDate(10)],
      ["Đà Lạt", futureDate(5)],
    ]);
    expect(view.placeOptions.map((o) => [o.name, o.destination])).toEqual([
      ["KS Bãi Sau", "Vũng Tàu"],
      ["KS Ngàn Sao", "Đà Lạt"],
    ]);
  });

  it("chốt chéo nơi → VALIDATION qua action lẫn gọi thẳng RPC, DB không đổi; đúng nơi thì được", async () => {
    const t = await twoPlaces();
    const before = await fingerprint(sql, t.tripId);
    const cross = await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateId("Đà Lạt"),
      placeOptionId: t.placeId("KS Bãi Sau"),
    });
    expect(cross).toMatchObject({
      ok: false,
      error: { code: "VALIDATION", message: expect.stringContaining("không thuộc nơi") },
    });
    const [{ device_id }] = await sql<{ device_id: string }[]>`
      select device_id from member_devices where trip_id = ${t.tripId}`;
    const [{ r }] = await sql`
      select app_close_trip(${t.tripId}, ${device_id}, ${t.dateId("Vũng Tàu")}, ${t.placeId("KS Ngàn Sao")}) as r`;
    expect(r).toEqual({ ok: false, code: "VALIDATION", reason: "PLACE_DESTINATION" });
    expect(await fingerprint(sql, t.tripId)).toBe(before);
    const right = await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateId("Đà Lạt"),
      placeOptionId: t.placeId("KS Ngàn Sao"),
    });
    expect(code(right)).toBe("ok");
  });

  it("chỗ ở của kèo tạo trước v1.5 (chưa rõ nơi) chốt với nơi nào cũng được", async () => {
    const t = await twoPlaces();
    await sql`update place_options set destination = null where trip_id = ${t.tripId}`;
    const r = await closeTrip({
      slug: t.slug,
      dateOptionId: t.dateId("Đà Lạt"),
      placeOptionId: t.placeId("KS Bãi Sau"),
    });
    expect(code(r)).toBe("ok");
  });

  it("sửa kèo: đổi tên nơi thì chỗ ở đi theo và giữ lượt chọn; đổi thứ tự nơi được", async () => {
    const t = await twoPlaces();
    const sao = t.placeId("KS Ngàn Sao");
    await setVote({ slug: t.slug, kind: "place", optionId: sao, on: true });
    const save = await updateTrip({
      slug: t.slug,
      title: "Đi chơi Tết",
      dateRanges: [{ ...at("Đà Lạt mộng mơ", 5), id: t.dateId("Đà Lạt") }, at("Vũng Tàu", 10)],
      places: [{ ...stay("KS Ngàn Sao", "Đà Lạt mộng mơ"), id: sao }],
    });
    expect(code(save)).toBe("ok");
    const view = (await getTripView(t.slug))!;
    expect(view.dateOptions.map((o) => [o.destination, o.voterIds.length])).toEqual([
      ["Đà Lạt mộng mơ", 1],
      ["Vũng Tàu", 1],
    ]);
    expect(view.placeOptions).toMatchObject([
      { id: sao, destination: "Đà Lạt mộng mơ", voterIds: [view.creatorMemberId] },
    ]);
  });

  it("10 chỗ ở lưu được; chỗ ở ghi nơi lạ → VALIDATION, DB không đổi (kể cả gọi thẳng RPC)", async () => {
    const t = await twoPlaces();
    const dateRanges = [at("Vũng Tàu", 10), at("Đà Lạt", 5)];
    const many = Array.from({ length: 10 }, (_, i) =>
      stay(`Chỗ ${i}`, i < 5 ? "Vũng Tàu" : "Đà Lạt"),
    );
    expect(code(await updateTrip({ slug: t.slug, title: "x", dateRanges, places: many }))).toBe(
      "ok",
    );
    const before = await fingerprint(sql, t.tripId);
    const [{ device_id }] = await sql<{ device_id: string }[]>`
      select device_id from member_devices where trip_id = ${t.tripId}`;
    const [{ r }] = await sql`
      select app_update_trip(${t.tripId}, ${device_id}, 'x', ${sql.json(dateRanges)},
        ${sql.json([stay("Lạ", "Huế")])}) as r`;
    expect(r).toEqual({ ok: false, code: "VALIDATION", reason: "PLACE_DESTINATION" });
    expect(await fingerprint(sql, t.tripId)).toBe(before);
  });
});

describe("I-57 tạo kèo đã chốt ngày (US-36)", () => {
  it("đã chốt, đủ tab, ghi khoản chi được ngay, mở lại được", async () => {
    const t = await make({ closed: true, places: [stay("KS Ngàn Sao", null)], members: ["Linh"] });
    expect(t.view.trip).toMatchObject({
      status: "closed",
      canAddExpense: true,
      tabsOpen: true,
      closed: {
        dateOptionId: t.view.dateOptions[0].id,
        placeOptionId: t.view.placeOptions[0].id,
      },
    });
    const expense = await createExpense({
      slug: t.slug,
      title: "Ốc",
      amountVnd: 100_000,
      payerId: t.view.creatorMemberId,
      splitMemberIds: t.view.members.map((m) => m.id),
    });
    expect(code(expense)).toBe("ok");
    expect(code(await reopenVoting({ slug: t.slug }))).toBe("ok");
    expect((await getTripView(t.slug))!.trip.status).toBe("voting");
  });

  it("gọi thẳng RPC với 2 ngày, 2 chỗ hoặc kèm nơi đi → VALIDATION, không tạo kèo", async () => {
    for (const [ranges, places] of [
      [[at(null, 10), at(null, 15)], []],
      [[at(null, 10)], [stay("A", null), stay("B", null)]],
      [[at("Huế", 10)], []],
    ]) {
      const slug = `t${Math.random().toString(36).slice(2).padEnd(15, "0").slice(0, 15)}`;
      const [{ r }] = await sql`
        select app_create_trip(${slug}, 'x', 'Hùng', 'hung', ${sql.json(ranges)}, ${sql.json(places)},
          gen_random_uuid(), sha256('x'), '[]'::jsonb, true) as r`;
      expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
      expect(await sql`select 1 from trips where slug = ${slug}`).toHaveLength(0);
    }
  });
});

describe("I-58 chép tên nhóm cũ (R13, R12)", () => {
  it("tên có sẵn, không máy gốc, không tài khoản; ai nhận tên cũng đợi 24 giờ mới nhập được tài khoản", async () => {
    const t = await make({ members: ["Linh", "Tuấn"] });
    expect(t.view.members.map((m) => [m.name, m.isNew, m.hasPayoutAccount])).toEqual([
      ["Hùng", false, false],
      ["Linh", false, false],
      ["Tuấn", false, false],
    ]);
    const rows = await sql`
      select m.created_by_device_id, d.device_id from members m
      left join member_devices d on d.member_id = m.id
      where m.trip_id = ${t.tripId} and m.id <> ${t.view.creatorMemberId}`;
    expect(rows).toEqual([
      { created_by_device_id: null, device_id: null },
      { created_by_device_id: null, device_id: null },
    ]);

    newDevice();
    const linh = t.view.members.find((m) => m.name === "Linh")!;
    expect(await claimMember({ slug: t.slug, memberId: linh.id })).toMatchObject({
      ok: true,
      data: { newDevice: false },
    });
    // Cả nhóm thấy có người vừa nhận tên này; đổi ra rồi nhận lại không ghi thêm.
    const joined = async () =>
      (await getTripView(t.slug))!.activity.filter((a) => a.kind === "member_joined").length;
    expect(await joined()).toBe(1);
    expect(code(await releaseClaim({ slug: t.slug }))).toBe("ok");
    expect(code(await claimMember({ slug: t.slug, memberId: linh.id }))).toBe("ok");
    expect(await joined()).toBe(1);
    expect((await getTripView(t.slug))!.viewer.isOriginDevice).toBe(false);
    const save = await savePayoutAccount({
      slug: t.slug,
      bankBin: "970422",
      accountNumber: "000011112222",
      accountName: "NGUYEN VAN A",
    });
    expect(save).toMatchObject({
      ok: false,
      error: { code: "FORBIDDEN", details: { reason: "NEW_DEVICE_COOLDOWN" } },
    });
  });

  it("trùng tên người tạo → VALIDATION, không tạo kèo", async () => {
    newDevice();
    const r = await createTrip({
      title: "x",
      creatorName: "Hùng",
      dateRanges: [at(null, 10)],
      places: [],
      members: ["HUNG"],
    });
    expect(code(r)).toBe("VALIDATION");
  });
});

describe("I-59 tương thích với bản code đang chạy", () => {
  it("app_create_trip theo 9 tham số cũ vẫn chạy, chỗ ở không ghi nơi vẫn nhận; mỗi hàm một chữ ký", async () => {
    const old = await make({});
    const [other] = await sql<{ deviceId: string }[]>`
      select device_id as "deviceId" from member_devices where trip_id = ${old.tripId}`;
    const slug = `t${Math.random().toString(36).slice(2).padEnd(15, "0").slice(0, 15)}`;
    const { deviceId } = other;
    const [{ r }] = await sql<{ r: { ok: boolean; trip_id: string } }[]>`
      select app_create_trip(
        p_slug => ${slug}, p_title => 'x', p_creator_name => 'Hùng', p_name_key => 'hung',
        p_date_ranges => ${sql.json([at("Huế", 10), at("Vinh", 10)])},
        p_places => ${sql.json([{ name: "A", pricePerNightVnd: null, url: null }])},
        p_device_id => ${deviceId}, p_ip_key_hash => sha256('x'),
        p_ip_windows => '[]'::jsonb) as r`;
    expect(r.ok).toBe(true);
    created.push(r.trip_id);
    const [trip] = await sql`select status from trips where id = ${r.trip_id}`;
    expect(trip.status).toBe("voting");
    const sigs = await sql`
      select proname, count(*)::int as n from pg_proc
      where proname in ('app_create_trip', 'app_update_trip', 'app_close_trip') group by 1`;
    expect(sigs.map((s) => s.n)).toEqual([1, 1, 1]);
  });
});
