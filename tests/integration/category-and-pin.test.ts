import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createExpense, updateExpense } from "@/lib/actions/expenses";
import { updateTripPin } from "@/lib/actions/trip";
import { loadExpenseEvents } from "@/lib/db/expense-events";
import { callRpc } from "@/lib/db/rpc";
import { historyChanges } from "@/lib/view/expense-text";
import { getTripView } from "@/lib/view/get-trip-view";
import { toExpenseEvent } from "@/lib/view/sections/expenses";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, crewByAction, type Crew } from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { cleanupTrip } from "./helpers/trips";

// v1.2 PR 1 — phân loại khoản chi (R16) và ghim ghi chú, album ảnh (R17). 05-test-plan I-40..I-43.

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
const bia = (c: Crew, over: object = {}) => ({
  slug: c.trip.slug,
  title: "Bia",
  amountVnd: 200_000,
  payerId: c.id["Hùng"],
  splitMemberIds: [c.id["Hùng"], c.id["Linh"]],
  ...over,
});
const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? "ok" : r.error!.code);

describe("Phân loại khoản chi (R16)", () => {
  it("I-40 lưu, đổi, bỏ phân loại; view và lịch sử đúng; STALE trả phân loại hiện tại; giá trị lạ → VALIDATION", async () => {
    const c = await crew();
    actAs(c, "Hùng");
    const r = await createExpense(bia(c, { category: "food" }));
    if (!r.ok) throw new Error(r.error.code);
    const { expenseId } = r.data;
    const edit = (expectedVersion: number, over: object) =>
      updateExpense({ ...bia(c, over), expenseId, expectedVersion });
    const shown = async () => (await getTripView(c.trip.slug))!.expenses[0].category;

    expect(await shown()).toBe("food");
    expect(code(await edit(1, { category: "transport" }))).toBe("ok");
    expect(await shown()).toBe("transport");

    const stale = await edit(1, { category: "fun" });
    expect(stale).toMatchObject({
      ok: false,
      error: { code: "STALE", details: { current: { category: "transport" } } },
    });
    expect(code(await edit(2, { category: "quà" }))).toBe("VALIDATION");
    expect(code(await edit(2, { category: null }))).toBe("ok");
    expect(await shown()).toBeNull();

    const lines = (await loadExpenseEvents(c.trip.slug, expenseId))
      .map(toExpenseEvent)
      .flatMap((e) => (e ? historyChanges(e.before, e.after, () => "") : []));
    expect(lines.sort()).toEqual(
      ["Phân loại: Đi lại → không có", "Phân loại: Ăn uống → Đi lại"].sort(),
    );
  });

  it("I-41 bản code cũ gọi RPC không có p_category vẫn thêm và sửa được (không mơ hồ chữ ký)", async () => {
    const c = await crew();
    const device = await deviceOf(c, "Hùng");
    const args = {
      p_trip_id: c.trip.tripId,
      p_device_id: device,
      p_title: "Bia",
      p_amount_vnd: 200_000,
      p_payer_id: c.id["Hùng"],
      p_shares: [{ memberId: c.id["Hùng"], amountVnd: 200_000 }],
    };
    const made = await callRpc<{ expense_id: string }>("app_create_expense", args);
    if (!made.ok) throw new Error(made.code);
    expect(
      await callRpc("app_update_expense", {
        ...args,
        p_expense_id: made.expense_id,
        p_expected_version: 1,
      }),
    ).toMatchObject({ ok: true, version: 2 });
    const [row] = await sql`select category from expenses where id = ${made.expense_id}`;
    expect(row.category).toBeNull();
    const [n] = await sql<{ n: number }[]>`
      select count(*)::int as n from pg_proc
       where proname in ('app_create_expense', 'app_update_expense')`;
    expect(n.n).toBe(2);
  });
});

describe("Ghim ghi chú và album ảnh (R17)", () => {
  const url = "https://photos.app.goo.gl/abc";

  it("I-42 thành viên thường lưu, sửa một ô không đè ô kia, xóa; hoạt động không chép nội dung", async () => {
    const c = await crew();
    const { slug, tripId } = c.trip;
    const pin = async () => {
      const { trip } = (await getTripView(slug))!;
      return [trip.pinnedNote, trip.photoAlbumUrl];
    };
    const close = () => sql`
      update trips set status = 'closed', closed_at = now(),
             closed_date_option_id = ${c.trip.dateOptionIds[0]} where id = ${tripId}`;
    await close();
    actAs(c, "Linh");
    expect(
      code(await updateTripPin({ slug, pinnedNote: " \u20676h\ttập trung \r\n\n\n\nMang CCCD " })),
    ).toBe("ok");
    expect(await pin()).toEqual(["6h tập trung\n\nMang CCCD", null]);
    actAs(c, "Hùng");
    expect(code(await updateTripPin({ slug, photoAlbumUrl: url }))).toBe("ok");
    expect(await pin()).toEqual(["6h tập trung\n\nMang CCCD", url]);

    // Mở lại vote: ẩn hẳn khỏi dữ liệu gửi xuống máy; chốt lại thì còn nguyên.
    await sql`update trips set status = 'voting', closed_at = null, closed_date_option_id = null
               where id = ${tripId}`;
    expect(await pin()).toEqual([null, null]);
    await close();
    expect(await pin()).toEqual(["6h tập trung\n\nMang CCCD", url]);

    // Lưu mà không đổi gì: không thêm dòng hoạt động.
    const before = await fingerprint(sql, tripId);
    expect(code(await updateTripPin({ slug, photoAlbumUrl: url }))).toBe("ok");
    expect(await fingerprint(sql, tripId)).toBe(before);

    expect(code(await updateTripPin({ slug, pinnedNote: "  ", photoAlbumUrl: "" }))).toBe("ok");
    expect(await pin()).toEqual([null, null]);

    const { activity } = (await getTripView(slug))!;
    expect(activity.filter((a) => a.kind === "trip_pin_updated").map((a) => a.text)).toEqual([
      "Hùng cập nhật ghi chú và link album ảnh",
      "Hùng cập nhật link album ảnh",
      "Linh cập nhật ghi chú",
    ]);
    const [events] = await sql<{ t: string }[]>`
      select string_agg(payload::text, '') as t from trip_events
       where trip_id = ${tripId} and kind = 'trip_pin_updated'`;
    expect(events.t).not.toMatch(/CCCD|photos/);
  });

  it("I-44 ghi tên người ghim ghi chú gần nhất; sự kiện khác dồn dập không đẩy mất banner hay tên người ghim", async () => {
    const c = await crew();
    const { slug, tripId } = c.trip;
    await sql`update trips set status = 'closed', closed_at = now(),
              closed_date_option_id = ${c.trip.dateOptionIds[0]} where id = ${tripId}`;
    actAs(c, "Linh");
    expect((await getTripView(slug))!.trip.pinnedNoteBy).toBeNull();
    await updateTripPin({ slug, pinnedNote: "6h tập trung" });
    actAs(c, "Hùng");
    await updateTripPin({ slug, photoAlbumUrl: url }); // chỉ đổi link: người ghim ghi chú vẫn là Linh
    expect(code(await createExpense(bia(c)))).toBe("ok");
    await sql`
      insert into trip_events (trip_id, kind, actor_member_id, payload)
      select ${tripId}, 'trip_pin_updated', ${c.id["Hùng"]}, '{"note": false, "album": true}'::jsonb
        from generate_series(1, 250)`;

    actAs(c, "Linh");
    const view = (await getTripView(slug))!;
    expect(view.trip.pinnedNoteBy).toBe("Linh");
    expect(view.me!.unseenChanges?.items[0]).toMatchObject({
      kind: "created",
      expenseTitle: "Bia",
    });
    expect(view.activity).toHaveLength(100);

    actAs(c, "Hùng");
    await updateTripPin({ slug, pinnedNote: "" });
    expect((await getTripView(slug))!.trip.pinnedNoteBy).toBeNull();
  });

  it("I-42 ô không gửi giữ giá trị trong DB lúc hàm SQL chạy, không dùng giá trị đọc trước đó", async () => {
    const c = await crew();
    const { slug, tripId } = c.trip;
    actAs(c, "Hùng");
    await updateTripPin({ slug, pinnedNote: "ghi chú của Hùng" });
    const r = await callRpc("app_update_trip_pin", {
      p_trip_id: tripId,
      p_device_id: await deviceOf(c, "Linh"),
      p_pinned_note: null,
      p_photo_album_url: url,
      p_set_note: false,
      p_set_album: true,
    });
    expect(r.ok).toBe(true);
    const [row] = await sql`select pinned_note, photo_album_url from trips where id = ${tripId}`;
    expect(row).toEqual({ pinned_note: "ghi chú của Hùng", photo_album_url: url });
    const [event] = await sql`
      select payload from trip_events where trip_id = ${tripId} order by id desc limit 1`;
    expect(event.payload).toEqual({ note: false, album: true });
  });

  it("I-42 ghi chú quá 500 ký tự, link không phải https → VALIDATION kèm câu tiếng Việt, DB không đổi", async () => {
    const c = await crew();
    actAs(c, "Hùng");
    const before = await fingerprint(sql, c.trip.tripId);
    const errorOf = async (input: object) => {
      const r = await updateTripPin({ slug: c.trip.slug, ...input });
      if (r.ok) return "ok";
      const f = r.error.details!.fieldErrors as Record<string, string[]>;
      return (f.pinnedNote ?? f.photoAlbumUrl)[0];
    };
    expect(await errorOf({ pinnedNote: "a".repeat(501) })).toBe("Ghi chú tối đa 500 ký tự");
    for (const bad of ["javascript:alert(1)", "http://a.vn", "photos.app.goo.gl/x", "https://"]) {
      expect(await errorOf({ photoAlbumUrl: bad })).toBe("Link ảnh cần bắt đầu bằng https://");
    }
    expect(await errorOf({ photoAlbumUrl: `https://a.vn/${"x".repeat(500)}` })).toBe(
      "Link ảnh tối đa 500 ký tự",
    );
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);
  });

  it("I-43 IDOR: thành viên kèo khác không sửa được, qua action và gọi thẳng hàm SQL; slug sai → TRIP_NOT_FOUND", async () => {
    const a = await crew(["Hùng"]);
    const b = await crew(["Lan"]);
    const before = await fingerprint(sql, a.trip.tripId);
    actAs(b, "Lan");
    expect(code(await updateTripPin({ slug: a.trip.slug, pinnedNote: "x" }))).toBe("NOT_MEMBER");
    expect(
      await callRpc("app_update_trip_pin", {
        p_trip_id: a.trip.tripId,
        p_device_id: await deviceOf(b, "Lan"),
        p_pinned_note: "x",
        p_photo_album_url: null,
      }),
    ).toMatchObject({ ok: false, code: "NOT_MEMBER" });
    expect(await fingerprint(sql, a.trip.tripId)).toBe(before);
    expect(code(await updateTripPin({ slug: "A".repeat(16), pinnedNote: "x" }))).toBe(
      "TRIP_NOT_FOUND",
    );
  });
});
