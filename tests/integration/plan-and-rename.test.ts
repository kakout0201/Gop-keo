import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { claimMember, joinAsNewMember, renameMember } from "@/lib/actions/members";
import {
  addPlanItems,
  deletePlanItem,
  savePlanItem,
  setPlanItemDone,
  setPlanUrl,
} from "@/lib/actions/plan";
import { myTrips } from "@/lib/db/my-trips";
import { callRpc } from "@/lib/db/rpc";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, crewByAction, type Crew } from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { cleanupTrip, reopenInDb } from "./helpers/trips";

// v1.3 PR 2 — lịch trình (R18), sửa tên, "Kèo của bạn". 05-test-plan I-45..I-49.

let sql: Sql;
const created: string[] = [];
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});
beforeEach(() => newDevice());

async function crew(names: readonly string[] = ["Hùng", "Linh"]): Promise<Crew> {
  const c = await crewByAction(sql, names);
  created.push(c.trip.tripId);
  return c;
}
const deviceOf = async (c: Crew, name: string) => {
  const [row] = await sql<{ device_id: string }[]>`
    select device_id from member_devices where trip_id = ${c.trip.tripId} and member_id = ${c.id[name]}`;
  return row.device_id;
};
const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? "ok" : r.error!.code);
const input = (c: Crew, over: object = {}) => ({
  slug: c.trip.slug,
  itemId: null,
  expectedVersion: null,
  dayNo: 1,
  time: "07:30",
  title: "Ăn sáng",
  note: "",
  url: "",
  assigneeId: null,
  ...over,
});
const items = async (c: Crew) => (await getTripView(c.trip.slug))!.plan.flatMap((d) => d.items);

describe("Lịch trình (R18)", () => {
  it("I-45 thành viên thường thêm, sửa, tích xong, xóa; người khác sửa trước → STALE; mục đã xóa → báo", async () => {
    const c = await crew();
    actAs(c, "Linh");
    expect(
      code(
        await savePlanItem(
          input(c, {
            assigneeId: c.id["Hùng"],
            url: "https://maps.app.goo.gl/a",
            note: "a\n\n\nb",
          }),
        ),
      ),
    ).toBe("ok");
    const [first] = await items(c);
    expect(first).toMatchObject({
      dayNo: 1,
      time: "07:30",
      title: "Ăn sáng",
      note: "a\n\nb",
      url: "https://maps.app.goo.gl/a",
      assigneeId: c.id["Hùng"],
      done: false,
      version: 1,
    });

    // Tích xong không đổi version; chuyển sang "Chuẩn bị" thì bỏ giờ.
    actAs(c, "Hùng");
    expect(code(await setPlanItemDone({ slug: c.trip.slug, itemId: first.id, done: true }))).toBe(
      "ok",
    );
    const edit = (expectedVersion: number, over: object = {}) =>
      savePlanItem(input(c, { itemId: first.id, expectedVersion, dayNo: 0, ...over }));
    expect(code(await edit(1))).toBe("ok");
    expect(await items(c)).toMatchObject([{ dayNo: 0, time: null, done: true, version: 2 }]);

    actAs(c, "Linh");
    expect(code(await edit(1, { title: "Đè" }))).toBe("STALE");
    const remove = (expectedVersion: number) =>
      deletePlanItem({ slug: c.trip.slug, itemId: first.id, expectedVersion });
    expect(code(await remove(1))).toBe("STALE");
    expect(code(await remove(2))).toBe("ok");
    expect(await items(c)).toEqual([]);
    expect(await edit(2)).toMatchObject({
      ok: false,
      error: { message: "Mục này vừa bị người khác xóa." },
    });
    const { activity } = (await getTripView(c.trip.slug))!;
    expect(activity[0].text).toBe('Linh xóa "Ăn sáng" khỏi lịch trình');
  });

  it("I-46 dữ liệu sai → VALIDATION, DB không đổi; mục thứ 101 → LIMIT_REACHED", async () => {
    const c = await crew();
    actAs(c, "Hùng");
    const before = await fingerprint(sql, c.trip.tripId);
    for (const bad of [
      { title: "  " },
      { title: "a".repeat(81) },
      { dayNo: 15 },
      { dayNo: -1 },
      { dayNo: 1.5 },
      { time: "25:00" },
      { url: "javascript:alert(1)" },
      { url: "http://a.vn" },
      { note: "a".repeat(301) },
    ])
      expect(code(await savePlanItem(input(c, bad))), JSON.stringify(bad)).toBe("VALIDATION");
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);

    await sql`insert into plan_items (trip_id, day_no, title)
              select ${c.trip.tripId}, 1, 'Việc ' || n from generate_series(1, 100) n`;
    expect(code(await savePlanItem(input(c)))).toBe("LIMIT_REACHED");
  });

  it("I-47 IDOR: người kèo khác, mục hoặc người của kèo khác, gọi thẳng RPC → bị từ chối, DB không đổi", async () => {
    const [a, b] = [await crew(), await crew(["Khoa", "Mai"])];
    actAs(b, "Khoa");
    await savePlanItem(input(b));
    const [theirs] = await items(b);
    const before = [await fingerprint(sql, a.trip.tripId), await fingerprint(sql, b.trip.tripId)];

    expect(code(await savePlanItem(input(a)))).toBe("NOT_MEMBER");
    actAs(a, "Hùng");
    const asA = { slug: a.trip.slug, itemId: theirs.id };
    expect(code(await savePlanItem(input(a, { itemId: theirs.id, expectedVersion: 1 })))).toBe(
      "TRIP_NOT_FOUND",
    );
    expect(code(await setPlanItemDone({ ...asA, done: true }))).toBe("TRIP_NOT_FOUND");
    expect(code(await deletePlanItem({ ...asA, expectedVersion: 1 }))).toBe("TRIP_NOT_FOUND");
    expect(code(await savePlanItem(input(a, { assigneeId: b.id["Khoa"] })))).toBe("TRIP_NOT_FOUND");
    const intruder = { p_trip_id: b.trip.tripId, p_device_id: await deviceOf(a, "Hùng") };
    expect(
      await callRpc("app_delete_plan_item", {
        ...intruder,
        p_item_id: theirs.id,
        p_expected_version: 1,
      }),
    ).toMatchObject({ code: "NOT_MEMBER" });
    expect(
      await callRpc("app_set_plan_item_done", { ...intruder, p_item_id: theirs.id, p_done: true }),
    ).toMatchObject({ code: "NOT_MEMBER" });
    expect(
      await callRpc("app_rename_member", { ...intruder, p_display_name: "X", p_name_key: "x" }),
    ).toMatchObject({ code: "NOT_MEMBER" });
    expect([await fingerprint(sql, a.trip.tripId), await fingerprint(sql, b.trip.tripId)]).toEqual(
      before,
    );
  });
});

describe("Thêm nhiều việc một lúc và link tham khảo (US-34, US-35)", () => {
  const add = (c: Crew, titles: string[], over: object = {}) =>
    addPlanItems({
      slug: c.trip.slug,
      dayNo: 1,
      items: titles.map((title) => ({ time: null, title })),
      ...over,
    });

  it("I-53 thêm cả loạt: đúng thứ tự dòng, có giờ xếp trước; việc chuẩn bị bỏ giờ", async () => {
    const c = await crew();
    actAs(c, "Linh");
    const titles = Array.from({ length: 30 }, (_, i) => `Việc ${i + 1}`);
    expect(code(await add(c, titles))).toBe("ok");
    expect((await items(c)).map((i) => i.title)).toEqual(titles);
    // Mạng rớt sau khi đã lưu, bấm lại: không thêm hai lần. Thêm một dòng mới thì là loạt khác.
    expect(code(await add(c, titles))).toBe("ok");
    expect(await items(c)).toHaveLength(30);
    expect(code(await add(c, ["Việc 1", "Việc mới"]))).toBe("ok");
    expect(await items(c)).toHaveLength(32);
    const timed = [{ time: "07:30", title: "Ăn sáng" }];
    expect(code(await add(c, [], { items: timed }))).toBe("ok");
    expect((await items(c))[0]).toMatchObject({ time: "07:30", title: "Ăn sáng", dayNo: 1 });
    expect(code(await add(c, [], { items: timed, dayNo: 0 }))).toBe("ok");
    expect((await items(c))[0]).toMatchObject({ time: null, title: "Ăn sáng", dayNo: 0 });
  });

  it("I-53 sai một dòng hoặc vượt 100 mục → không thêm dòng nào", async () => {
    const c = await crew();
    actAs(c, "Hùng");
    await sql`insert into plan_items (trip_id, day_no, title)
              select ${c.trip.tripId}, 1, 'Việc ' || n from generate_series(1, 98) n`;
    const before = await fingerprint(sql, c.trip.tripId);
    for (const [bad, over] of [
      [["ok", "a".repeat(81)], {}],
      [["ok", " "], {}],
      [[], {}],
      [Array.from({ length: 31 }, () => "x"), {}],
      [["ok"], { dayNo: 15 }],
      [[], { items: [{ time: "24:00", title: "ok" }] }],
    ] as [string[], object][])
      expect(code(await add(c, bad, over))).toBe("VALIDATION");
    expect(code(await add(c, ["a", "b", "c"]))).toBe("LIMIT_REACHED");
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);
    expect(code(await add(c, ["a", "b"]))).toBe("ok");
  });

  it("I-54 link tham khảo: ai cũng dán, đổi, bỏ được; có hoạt động; chỉ nhận https", async () => {
    const c = await crew();
    const { slug, tripId } = c.trip;
    actAs(c, "Linh");
    const url = "https://vt.tiktok.com/abc/";
    expect(code(await setPlanUrl({ slug, url }))).toBe("ok");
    const view = (await getTripView(slug))!;
    expect(view.planUrl).toBe(url);
    expect(view.activity[0].text).toBe("Linh cập nhật link lịch trình tham khảo");
    const before = await fingerprint(sql, tripId);
    expect(code(await setPlanUrl({ slug, url }))).toBe("ok"); // không đổi gì: không thêm hoạt động
    for (const bad of ["http://a.vn", "javascript:alert(1)", `https://a.vn/${"a".repeat(500)}`])
      expect(code(await setPlanUrl({ slug, url: bad }))).toBe("VALIDATION");
    expect(await fingerprint(sql, tripId)).toBe(before);
    expect(code(await setPlanUrl({ slug, url: " " }))).toBe("ok");
    const after = (await getTripView(slug))!;
    expect(after.planUrl).toBeNull();
    // Đổi liên tục chỉ ghi một dòng trong 10 phút, không đẩy mất cảnh báo khác.
    expect(after.activity.filter((a) => a.text.includes("link lịch trình"))).toHaveLength(1);
  });

  it("I-55 IDOR: người kèo khác, kể cả gọi thẳng RPC → NOT_MEMBER, DB không đổi", async () => {
    const [a, b] = [await crew(), await crew(["Khoa", "Mai"])];
    const before = await fingerprint(sql, b.trip.tripId);
    actAs(a, "Hùng");
    expect(code(await add(b, ["x"]))).toBe("NOT_MEMBER");
    expect(code(await setPlanUrl({ slug: b.trip.slug, url: "https://a.vn" }))).toBe("NOT_MEMBER");
    const intruder = { p_trip_id: b.trip.tripId, p_device_id: await deviceOf(a, "Hùng") };
    expect(
      await callRpc("app_add_plan_items", {
        ...intruder,
        p_day_no: 1,
        p_items: [{ time: null, title: "x" }],
      }),
    ).toMatchObject({ code: "NOT_MEMBER" });
    expect(await callRpc("app_set_plan_url", { ...intruder, p_url: "https://a.vn" })).toMatchObject(
      { code: "NOT_MEMBER" },
    );
    expect(await fingerprint(sql, b.trip.tripId)).toBe(before);
  });
});

describe("Sửa tên và Kèo của bạn", () => {
  it("I-48 sửa tên của mình; trùng người khác → NAME_TAKEN; chỉ đổi dấu thì được; tên trống → VALIDATION", async () => {
    const c = await crew(["Hùng", "Tuán"]);
    const { slug, tripId } = c.trip;
    actAs(c, "Tuán");
    const rename = (displayName: string) => renameMember({ slug, displayName });
    const before = await fingerprint(sql, tripId);
    expect(code(await rename("HUNG"))).toBe("NAME_TAKEN");
    expect(code(await rename("🎉"))).toBe("VALIDATION");
    expect(code(await rename("Tuán"))).toBe("ok"); // không đổi gì: không thêm hoạt động
    expect(await fingerprint(sql, tripId)).toBe(before);
    expect(code(await rename("Tuấn"))).toBe("ok");
    const view = (await getTripView(slug))!;
    expect(view.members.map((m) => m.name)).toEqual(["Hùng", "Tuấn"]);
    expect(view.viewer.memberId).toBe(c.id["Tuán"]);
    expect(view.activity[0].text).toBe("Tuán đổi tên thành Tuấn");
  });

  it("I-50 máy lạ nhận tên người khác không đổi được tên đó để lập tên giả và né 24 giờ (R12)", async () => {
    const c = await crew(["Hùng", "Linh"]);
    const { slug, tripId } = c.trip;
    newDevice();
    expect(
      code(await claimMember({ slug, memberId: c.id["Hùng"], confirmOtherDevice: true })),
    ).toBe("ok");
    const before = await fingerprint(sql, tripId);
    expect(code(await renameMember({ slug, displayName: "Hùng cũ" }))).toBe("FORBIDDEN");
    expect(await fingerprint(sql, tripId)).toBe(before);
    expect(code(await joinAsNewMember({ slug, displayName: "Hùng" }))).not.toBe("ok");
  });

  it("I-49 trang chủ chỉ thấy kèo máy mình đang gắn tên, ghi đúng trạng thái", async () => {
    const [a, b] = [await crew(), await crew(["Khoa", "Mai"])];
    newDevice();
    expect(await myTrips()).toEqual([]);
    actAs(a, "Linh");
    await reopenInDb(sql, a.trip.tripId);
    expect((await myTrips()).map((t) => [t.slug, t.status])).toEqual([
      [a.trip.slug, "Đang chọn ngày"],
    ]);
    actAs(b, "Mai");
    const [closed] = await myTrips();
    expect(closed.slug).toBe(b.trip.slug);
    expect(closed.status).toMatch(/^Đã chốt .*\d+\/\d+$/);
  });
});
