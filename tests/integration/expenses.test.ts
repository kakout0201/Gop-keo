import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createExpense,
  deleteExpense,
  markChangesSeen,
  updateExpense,
} from "@/lib/actions/expenses";
import { claimMember } from "@/lib/actions/members";
import { formatVnd } from "@/lib/domain/money";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import {
  actAs,
  addExpense,
  BIA_5,
  BIA_6,
  crewByAction,
  idsOf,
  seedVungTau,
  VUNG_TAU,
  type Crew,
} from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { cleanupTrip, closeInDb, reopenInDb } from "./helpers/trips";

// Slice 04 — chi tiêu (04-contracts §3.4; 05-test-plan I-7, I-8, I-11, I-24; 06-acceptance AC-09..AC-11).
// Mọi ghi đi qua đúng Server Action với cookie thiết bị giả; số liệu theo dữ liệu mẫu Vũng Tàu (05-test-plan §7).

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

async function crew(names?: readonly string[]): Promise<Crew> {
  const c = await crewByAction(sql, names);
  created.push(c.trip.tripId);
  return c;
}

type Result = { ok: boolean; error?: { code: string; message: string; details?: unknown } };
const code = (r: Result) => (r.ok ? "ok" : r.error!.code);

const NBSP = " ";

async function sharesOf(expenseId: string): Promise<Record<string, number>> {
  const rows = await sql<{ member_id: string; amount_vnd: number }[]>`
    select member_id, amount_vnd::int as amount_vnd from expense_shares where expense_id = ${expenseId}`;
  return Object.fromEntries(rows.map((r) => [r.member_id, r.amount_vnd]));
}

async function moneyVersion(tripId: string): Promise<number> {
  const [row] = await sql<
    { v: number }[]
  >`select money_version::int as v from trips where id = ${tripId}`;
  return row.v;
}

describe("Khoản chi vừa bị người khác xóa (AC-11.11)", () => {
  it("sửa hoặc xóa tiếp → TRIP_NOT_FOUND kèm đúng câu, không nói 'không tìm thấy kèo'", async () => {
    const c = await crew(["Hùng", "Khoa"]);
    actAs(c, "Hùng");
    const input = {
      slug: c.trip.slug,
      title: "Bia",
      amountVnd: 100_000,
      payerId: c.id["Hùng"],
      splitMemberIds: idsOf(c, ["Hùng", "Khoa"]),
      fixedShares: [],
      category: null,
    };
    const made = await createExpense(input);
    if (!made.ok) throw new Error(made.error.code);
    const target = { slug: c.trip.slug, expenseId: made.data.expenseId, expectedVersion: 1 };
    // Người trong phần chia vừa bị xóa tên: khoản chi vẫn còn, không được báo là đã xóa.
    const badMember = await updateExpense({
      ...input,
      ...target,
      splitMemberIds: ["00000000-0000-4000-8000-000000000000"],
    });
    expect(badMember).toMatchObject({
      error: { message: expect.stringContaining("Có tên không còn trong kèo") },
    });
    expect(code(await deleteExpense(target))).toBe("ok");
    const gone = {
      ok: false,
      error: {
        code: "TRIP_NOT_FOUND",
        message: "Khoản chi này vừa được xóa.",
        details: { expenseGone: true },
      },
    };
    expect(await updateExpense({ ...input, ...target })).toEqual(gone);
    expect(await deleteExpense(target)).toEqual(gone);
  });
});

type Snap = {
  title: string;
  amountVnd: number;
  payerId: string;
  shares: { memberId: string; amountVnd: number }[];
};
type EventRow = {
  id: number;
  kind: string;
  actor_member_id: string;
  expense_id: string | null;
  payload: { before: Snap | null; after: Snap | null };
};

async function expenseEvents(tripId: string): Promise<EventRow[]> {
  return sql<EventRow[]>`
    select id::int as id, kind, actor_member_id, expense_id, payload from trip_events
    where trip_id = ${tripId} and kind like 'expense_%' order by id`;
}

const shareMap = (shares: { memberId: string; amountVnd: number }[]) =>
  Object.fromEntries(shares.map((s) => [s.memberId, s.amountVnd]));

async function viewAs(c: Crew, name: string) {
  actAs(c, name);
  const view = await getTripView(c.trip.slug);
  expect(view).not.toBeNull();
  return view!;
}

// Số dư theo thứ tự vào kèo (R4: + nhận, − nợ).
const balancesOf = (c: Crew, names: readonly string[], amounts: number[]) =>
  names.map((n, i) => ({ memberId: c.id[n], balanceVnd: amounts[i] }));

describe("I-7 createExpense (US-09, R3)", () => {
  it("I-51 chưa chốt → NOT_CLOSED, DB không đổi (người ngoài vẫn NOT_MEMBER); chốt rồi → ok; mở lại mà đã có khoản → vẫn ghi được", async () => {
    const c = await crew();
    const add = () =>
      createExpense({
        slug: c.trip.slug,
        title: "Bia",
        amountVnd: 70_000,
        payerId: c.id["Tuấn"],
        splitMemberIds: idsOf(c, VUNG_TAU),
      });
    await reopenInDb(sql, c.trip.tripId);
    newDevice();
    expect(code(await add())).toBe("NOT_MEMBER");
    actAs(c, "Tuấn");
    const before = await moneyVersion(c.trip.tripId);
    const early = await add();
    expect(early.ok ? "ok" : early.error).toMatchObject({
      code: "NOT_CLOSED",
      message: "Kèo chưa chốt. Chốt kèo xong mới ghi chi tiêu được.",
    });
    expect(await moneyVersion(c.trip.tripId)).toBe(before);
    expect((await getTripView(c.trip.slug))!.trip).toMatchObject({
      canAddExpense: false,
      tabsOpen: false,
    });

    await closeInDb(sql, c.trip);
    expect(code(await add())).toBe("ok");
    await reopenInDb(sql, c.trip.tripId);
    expect((await getTripView(c.trip.slug))!.trip).toMatchObject({
      canAddExpense: true,
      tabsOpen: true,
    });
    expect(code(await add())).toBe("ok");
  });

  it("I-7 600.000 chia 7, Tuấn trả: 6 × 86.000, Tuấn 84.000; tổng = số tiền; sự kiện expense_created; money_version +1", async () => {
    const c = await crew();
    const mv = await moneyVersion(c.trip.tripId);
    actAs(c, "Tuấn");
    const r = await createExpense({
      slug: c.trip.slug,
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Tuấn"],
      splitMemberIds: idsOf(c, VUNG_TAU).reverse(), // thứ tự gửi lên không ảnh hưởng
    });
    expect(code(r)).toBe("ok");
    const expenseId = r.ok ? r.data.expenseId : "";
    expect(expenseId).toMatch(/^[0-9a-f-]{36}$/);

    const expected = Object.fromEntries(
      VUNG_TAU.map((n) => [c.id[n], n === "Tuấn" ? 84_000 : 86_000]),
    );
    const shares = await sharesOf(expenseId);
    expect(shares).toEqual(expected);
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBe(600_000);

    const [row] = await sql`
      select title, amount_vnd::int as amount, payer_member_id, created_by_member_id, updated_by_member_id,
             version, deleted_at
      from expenses where id = ${expenseId} and trip_id = ${c.trip.tripId}`;
    expect(row).toMatchObject({
      title: "Bia",
      amount: 600_000,
      payer_member_id: c.id["Tuấn"],
      created_by_member_id: c.id["Tuấn"],
      updated_by_member_id: c.id["Tuấn"],
      version: 1,
      deleted_at: null,
    });

    const events = await expenseEvents(c.trip.tripId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: "expense_created",
      actor_member_id: c.id["Tuấn"],
      expense_id: expenseId,
    });
    expect(events[0].payload.before).toBeNull();
    const after = events[0].payload.after!;
    expect(after).toMatchObject({ title: "Bia", amountVnd: 600_000, payerId: c.id["Tuấn"] });
    expect(after.shares).toHaveLength(7);
    expect(shareMap(after.shares)).toEqual(expected);
    expect(await moneyVersion(c.trip.tripId)).toBe(mv + 1);

    const view = await viewAs(c, "Tuấn");
    expect(view.expenses).toHaveLength(1);
    expect(view.expenses[0]).toMatchObject({
      id: expenseId,
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Tuấn"],
      version: 1,
      excludedIds: [],
      edited: false,
      canEdit: true,
    });
    expect(shareMap(view.expenses[0].shares)).toEqual(expected);
    expect(view.totals).toEqual({ expenseCount: 1, expenseSumVnd: 600_000 });
    expect(view.moneyVersion).toBe(mv + 1);
    expect(view.balances).toEqual(
      balancesOf(
        c,
        VUNG_TAU,
        VUNG_TAU.map((n) => (n === "Tuấn" ? 600_000 - 84_000 : -86_000)),
      ),
    );
  });

  it("I-7 (U-S4 qua server) 100.000 chia 3, người trả không trong danh sách: người vào kèo sớm nhất chịu chênh", async () => {
    const c = await crew(["Hùng", "Linh", "Nam", "Khoa"]);
    actAs(c, "Hùng");
    const r = await createExpense({
      slug: c.trip.slug,
      title: "Nước",
      amountVnd: 100_000,
      payerId: c.id["Hùng"],
      splitMemberIds: idsOf(c, ["Khoa", "Nam", "Linh"]),
    });
    expect(code(r)).toBe("ok");
    expect(await sharesOf(r.ok ? r.data.expenseId : "")).toEqual({
      [c.id["Linh"]]: 34_000,
      [c.id["Nam"]]: 33_000,
      [c.id["Khoa"]]: 33_000,
    });
  });

  it("AC-09.4 Zod: số tiền 999 / 500.000.001 / 1,5 / không chọn ai / chọn trùng / tên trống → VALIDATION, DB không đổi", async () => {
    const c = await crew(["Hùng", "Linh"]);
    actAs(c, "Hùng");
    const base = {
      slug: c.trip.slug,
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Hùng"],
      splitMemberIds: idsOf(c, ["Hùng", "Linh"]),
    };
    const before = await fingerprint(sql, c.trip.tripId);
    const cases: [string, Record<string, unknown>, string | null][] = [
      ["999", { ...base, amountVnd: 999 }, "amountVnd"],
      ["500.000.001", { ...base, amountVnd: 500_000_001 }, "amountVnd"],
      ["số lẻ 1.5", { ...base, amountVnd: 1.5 }, "amountVnd"],
      ["chuỗi số", { ...base, amountVnd: "600000" }, "amountVnd"],
      ["không chọn ai", { ...base, splitMemberIds: [] }, "splitMemberIds"],
      ["chọn trùng", { ...base, splitMemberIds: [c.id["Hùng"], c.id["Hùng"]] }, null],
      ["tên trống", { ...base, title: "   " }, "title"],
      ["payerId không phải uuid", { ...base, payerId: "hung" }, "payerId"],
    ];
    for (const [label, input, field] of cases) {
      const r = await createExpense(input);
      expect(code(r), label).toBe("VALIDATION");
      if (field && !r.ok) {
        const fieldErrors = (r.error.details as { fieldErrors?: Record<string, unknown> })
          ?.fieldErrors;
        expect(Object.keys(fieldErrors ?? {}), label).toContain(field);
      }
    }
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);

    // Biên hợp lệ: 1.000 ₫ và 500.000.000 ₫.
    expect(code(await createExpense({ ...base, amountVnd: 1_000 }))).toBe("ok");
    expect(code(await createExpense({ ...base, amountVnd: 500_000_000 }))).toBe("ok");
  });

  it("LIMIT_REACHED khi kèo đã có 200 khoản; DB không đổi", async () => {
    const c = await crew(["Hùng", "Linh"]);
    const hung = c.id["Hùng"];
    await sql`
      with e as (
        insert into expenses (trip_id, title, amount_vnd, payer_member_id, created_by_member_id, updated_by_member_id)
        select ${c.trip.tripId}, 'Khoản ' || g, 1000, ${hung}, ${hung}, ${hung} from generate_series(1, 199) g
        returning id)
      insert into expense_shares (trip_id, expense_id, member_id, amount_vnd)
      select ${c.trip.tripId}, id, ${hung}, 1000 from e`;
    const input = {
      slug: c.trip.slug,
      title: "Cà phê",
      amountVnd: 140_000,
      payerId: c.id["Linh"],
      splitMemberIds: idsOf(c, ["Hùng", "Linh"]),
    };
    actAs(c, "Linh");
    expect(code(await createExpense(input))).toBe("ok"); // khoản thứ 200
    const before = await fingerprint(sql, c.trip.tripId);
    const over = await createExpense(input);
    expect(code(over)).toBe("LIMIT_REACHED");
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);
  });
});

describe("I-8 updateExpense / deleteExpense (US-11, R9)", () => {
  it("I-8 người không có quyền → FORBIDDEN; version cũ → STALE kèm khoản hiện tại; DB không đổi khi lỗi", async () => {
    const c = await crew(["Hùng", "Linh", "Tuấn", "Mai"]);
    const bia = await addExpense(c, {
      by: "Tuấn",
      title: "Bia",
      amountVnd: 600_000,
      payer: "Tuấn",
      split: ["Hùng", "Linh", "Tuấn", "Mai"],
    });
    const edit = (over: Record<string, unknown> = {}) => ({
      slug: c.trip.slug,
      expenseId: bia,
      expectedVersion: 1,
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Tuấn"],
      splitMemberIds: idsOf(c, ["Hùng", "Linh", "Tuấn"]),
      ...over,
    });

    // Mai không ghi, không trả, không tạo kèo.
    actAs(c, "Mai");
    let before = await fingerprint(sql, c.trip.tripId);
    const forbidden = await updateExpense(edit());
    expect(code(forbidden)).toBe("FORBIDDEN");
    expect(forbidden.ok ? "" : forbidden.error.message).toMatch(/^Chỉ .+ mới làm được việc này\.$/);
    expect(
      code(await deleteExpense({ slug: c.trip.slug, expenseId: bia, expectedVersion: 1 })),
    ).toBe("FORBIDDEN");
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);

    // Tuấn (người ghi + người trả) sửa: chia 4 → chia 3.
    const mv = await moneyVersion(c.trip.tripId);
    actAs(c, "Tuấn");
    const updated = await updateExpense(edit());
    expect(updated).toEqual({ ok: true, data: { expenseId: bia, version: 2 } });
    expect(await sharesOf(bia)).toEqual({
      [c.id["Hùng"]]: 200_000,
      [c.id["Linh"]]: 200_000,
      [c.id["Tuấn"]]: 200_000,
    });
    expect(await moneyVersion(c.trip.tripId)).toBe(mv + 1);
    const events = await expenseEvents(c.trip.tripId);
    const last = events[events.length - 1];
    expect(last).toMatchObject({
      kind: "expense_updated",
      actor_member_id: c.id["Tuấn"],
      expense_id: bia,
    });
    expect(last.payload.before).toMatchObject({ title: "Bia", amountVnd: 600_000 });
    expect(shareMap(last.payload.before!.shares)).toEqual(
      Object.fromEntries(idsOf(c, ["Hùng", "Linh", "Tuấn", "Mai"]).map((id) => [id, 150_000])),
    );
    expect(shareMap(last.payload.after!.shares)).toEqual(await sharesOf(bia));
    const [row] = await sql`select version, updated_by_member_id from expenses where id = ${bia}`;
    expect(row).toEqual({ version: 2, updated_by_member_id: c.id["Tuấn"] });

    // Hùng (người tạo kèo) còn giữ version 1 → STALE, kèm khoản hiện tại để form hiện số mới (AC-11.5).
    actAs(c, "Hùng");
    before = await fingerprint(sql, c.trip.tripId);
    const stale = await updateExpense(edit({ amountVnd: 900_000 }));
    expect(code(stale)).toBe("STALE");
    expect(stale.ok ? "" : stale.error.message).toBe("Số liệu vừa thay đổi. Mình đã tải số mới.");
    const current = (stale.ok ? {} : stale.error.details?.current) as {
      splitMemberIds: string[];
    };
    expect(current).toMatchObject({
      id: bia,
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Tuấn"],
      version: 2,
    });
    expect([...current.splitMemberIds].sort()).toEqual(idsOf(c, ["Hùng", "Linh", "Tuấn"]).sort());
    const staleDelete = await deleteExpense({
      slug: c.trip.slug,
      expenseId: bia,
      expectedVersion: 1,
    });
    expect(code(staleDelete)).toBe("STALE");
    expect(staleDelete.ok ? undefined : staleDelete.error.details?.current).toMatchObject({
      id: bia,
      version: 2,
    });
    expect(await fingerprint(sql, c.trip.tripId)).toBe(before);

    // Khoản đã sửa: nhãn "Đã sửa" (AC-11.4), Mai bị loại khỏi phần chia.
    const view = await viewAs(c, "Hùng");
    expect(view.expenses[0]).toMatchObject({
      id: bia,
      version: 2,
      edited: true,
      canEdit: true,
      excludedIds: [c.id["Mai"]],
    });

    // expectedVersion phải ≥ 1.
    expect(code(await updateExpense(edit({ expectedVersion: 0 })))).toBe("VALIDATION");
    expect(
      code(await deleteExpense({ slug: c.trip.slug, expenseId: bia, expectedVersion: 0 })),
    ).toBe("VALIDATION");
  });

  it("AC-11.6 xóa khoản → mất khỏi danh sách và số dư; hoạt động còn 'Tuấn đã xóa khoản Bia'; xóa mềm", async () => {
    const c = await crew();
    const { bia } = await seedVungTau(c, BIA_5);
    const mv = await moneyVersion(c.trip.tripId);
    actAs(c, "Tuấn");
    const r = await deleteExpense({ slug: c.trip.slug, expenseId: bia, expectedVersion: 1 });
    expect(r.ok).toBe(true);
    expect(await moneyVersion(c.trip.tripId)).toBe(mv + 1);

    const [row] = await sql`
      select deleted_at is not null as deleted, deleted_by_member_id from expenses where id = ${bia}`;
    expect(row).toEqual({ deleted: true, deleted_by_member_id: c.id["Tuấn"] });
    const events = await expenseEvents(c.trip.tripId);
    const last = events[events.length - 1];
    expect(last).toMatchObject({
      kind: "expense_deleted",
      actor_member_id: c.id["Tuấn"],
      expense_id: bia,
    });
    expect(last.payload.after).toBeNull();
    expect(last.payload.before).toMatchObject({ title: "Bia", amountVnd: 600_000 });

    const view = await viewAs(c, "Hùng");
    expect(view.expenses.map((e) => e.title).sort()).toEqual(["Homestay", "Hải sản tối"].sort());
    expect(view.totals).toEqual({ expenseCount: 2, expenseSumVnd: 5_250_000 });
    expect(view.balances).toEqual(
      balancesOf(
        c,
        VUNG_TAU,
        [2_050_000, 1_700_000, -750_000, -750_000, -750_000, -750_000, -750_000],
      ),
    );
    expect(view.activity.map((a) => a.text)).toContain("Tuấn đã xóa khoản Bia");

    // Khoa bị ảnh hưởng (đang chịu 120.000 ₫ của Bia) → banner có dòng "đã xóa".
    const khoa = await viewAs(c, "Khoa");
    expect(khoa.me!.unseenChanges!.items[0]).toMatchObject({
      kind: "deleted",
      actorId: c.id["Tuấn"],
      expenseTitle: "Bia",
      amountVnd: 600_000,
      summary: "đã xóa",
      myShareBeforeVnd: 120_000,
      myShareAfterVnd: 0,
    });
  });
});

describe("U-B1 số dư dữ liệu mẫu qua action + getTripView (AC-10.1, AC-11.1)", () => {
  it("3 khoản 5.850.000 ₫; số dư Hùng +1.930.000 … Khoa −870.000; quyền sửa theo vai", async () => {
    const c = await crew();
    const { homestay, haiSan, bia } = await seedVungTau(c, BIA_5);
    const expectedBalances = balancesOf(
      c,
      VUNG_TAU,
      [1_930_000, 1_580_000, -270_000, -750_000, -750_000, -870_000, -870_000],
    );

    const hung = await viewAs(c, "Hùng");
    expect(hung.totals).toEqual({ expenseCount: 3, expenseSumVnd: 5_850_000 });
    expect(hung.balances).toEqual(expectedBalances);
    const byId = Object.fromEntries(hung.expenses.map((e) => [e.id, e]));
    expect(byId[homestay]).toMatchObject({
      title: "Homestay",
      amountVnd: 2_800_000,
      excludedIds: [],
    });
    expect(byId[haiSan]).toMatchObject({ title: "Hải sản tối", amountVnd: 2_450_000 });
    expect(byId[bia]).toMatchObject({
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Tuấn"],
      excludedIds: idsOf(c, ["Mai", "Thảo"]),
      edited: false,
    });
    expect(shareMap(byId[bia].shares)).toEqual(
      Object.fromEntries(idsOf(c, BIA_5).map((id) => [id, 120_000])),
    );
    // Hùng là người tạo kèo → sửa được mọi khoản.
    expect(hung.expenses.every((e) => e.canEdit)).toBe(true);

    // AC-11.1: Tuấn (ghi + trả Bia) chỉ sửa được Bia; Mai không sửa được khoản nào.
    const tuan = await viewAs(c, "Tuấn");
    expect(Object.fromEntries(tuan.expenses.map((e) => [e.title, e.canEdit]))).toEqual({
      Homestay: false,
      "Hải sản tối": false,
      Bia: true,
    });
    const mai = await viewAs(c, "Mai");
    expect(mai.expenses.some((e) => e.canEdit)).toBe(false);
    expect(mai.balances).toEqual(expectedBalances);

    // Người chưa chọn tên vẫn xem được bảng chi tiêu, không sửa được gì.
    newDevice();
    const guest = (await getTripView(c.trip.slug))!;
    expect(guest.totals).toEqual({ expenseCount: 3, expenseSumVnd: 5_850_000 });
    expect(guest.expenses.some((e) => e.canEdit)).toBe(false);
    expect(guest.me).toBeNull();
  });
});

describe("I-24 banner khoản mới (R10, AC-11.7)", () => {
  it("I-24 Linh thêm Cà phê → Khoa có banner 'created', Linh không; người không bị tính không có; người trả có; Đã hiểu → hết", async () => {
    const c = await crew();
    await addExpense(c, {
      by: "Linh",
      title: "Cà phê",
      amountVnd: 140_000,
      payer: "Linh",
      split: VUNG_TAU,
    });

    const khoa = await viewAs(c, "Khoa");
    const banner = khoa.me!.unseenChanges!;
    expect(banner.items).toHaveLength(1);
    expect(banner.items[0]).toMatchObject({
      kind: "created",
      actorId: c.id["Linh"],
      expenseTitle: "Cà phê",
      amountVnd: 140_000,
      summary: `phần của bạn 20.000${NBSP}₫`,
      myShareBeforeVnd: 0,
      myShareAfterVnd: 20_000,
    });
    expect(banner).toMatchObject({ myOweBeforeVnd: 0, myOweNowVnd: 20_000 });
    expect(khoa.me!.dots.chiTieu).toBe(true);
    expect(khoa.activity.map((a) => a.text)).toContain(
      `Linh thêm khoản Cà phê ${formatVnd(140_000)}`,
    );

    // Người ghi không thấy banner của chính mình.
    const linh = await viewAs(c, "Linh");
    expect(linh.me!.unseenChanges).toBeNull();
    expect(linh.me!.dots.chiTieu).toBe(false);

    // Khoa bấm "Đã hiểu".
    actAs(c, "Khoa");
    expect((await markChangesSeen({ slug: c.trip.slug, upToEventId: banner.upToEventId })).ok).toBe(
      true,
    );
    const [read] = await sql`
      select expense_events_seen_id::int as seen from member_reads where member_id = ${c.id["Khoa"]}`;
    expect(read.seen).toBe(banner.upToEventId);
    const khoaSeen = await viewAs(c, "Khoa");
    expect(khoaSeen.me!.unseenChanges).toBeNull();
    expect(khoaSeen.me!.dots.chiTieu).toBe(false);

    // Linh thêm "Nước" chỉ chia Linh, Tuấn, Nam → Khoa không bị tính, không có banner; Nam có (mới nhất trước).
    await addExpense(c, {
      by: "Linh",
      title: "Nước",
      amountVnd: 60_000,
      payer: "Linh",
      split: ["Linh", "Tuấn", "Nam"],
    });
    const khoa2 = await viewAs(c, "Khoa");
    expect(khoa2.me!.unseenChanges).toBeNull();
    expect(khoa2.me!.dots.chiTieu).toBe(false);
    const nam = await viewAs(c, "Nam");
    expect(nam.me!.unseenChanges!.items.map((i) => [i.expenseTitle, i.myShareAfterVnd])).toEqual([
      ["Nước", 20_000],
      ["Cà phê", 20_000],
    ]);

    // Linh ghi khoản mà Hùng là người trả (Hùng không bị chia) → số Hùng được nhận đổi → Hùng có banner.
    await addExpense(c, {
      by: "Linh",
      title: "Taxi",
      amountVnd: 300_000,
      payer: "Hùng",
      split: ["Linh", "Tuấn", "Nam"],
    });
    const hung = await viewAs(c, "Hùng");
    const hungBanner = hung.me!.unseenChanges!;
    expect(hungBanner.items[0]).toMatchObject({
      kind: "created",
      actorId: c.id["Linh"],
      expenseTitle: "Taxi",
      amountVnd: 300_000,
      myShareBeforeVnd: 0,
      myShareAfterVnd: 0,
    });
    expect(hungBanner.items.map((i) => i.expenseTitle)).toEqual(["Taxi", "Cà phê"]);
    expect(hung.me!.dots.chiTieu).toBe(true);

    actAs(c, "Hùng");
    expect(
      (await markChangesSeen({ slug: c.trip.slug, upToEventId: hungBanner.upToEventId })).ok,
    ).toBe(true);
    const hungSeen = await viewAs(c, "Hùng");
    expect(hungSeen.me!.unseenChanges).toBeNull();
    expect(hungSeen.me!.dots.chiTieu).toBe(false);
  });

  it("markChangesSeen: upToEventId âm → VALIDATION; chưa chọn tên → NOT_MEMBER", async () => {
    const c = await crew(["Hùng", "Linh"]);
    actAs(c, "Hùng");
    expect(code(await markChangesSeen({ slug: c.trip.slug, upToEventId: -1 }))).toBe("VALIDATION");
    expect(code(await markChangesSeen({ slug: c.trip.slug, upToEventId: 1.5 }))).toBe("VALIDATION");
    newDevice();
    expect(code(await markChangesSeen({ slug: c.trip.slug, upToEventId: 0 }))).toBe("NOT_MEMBER");
  });
});

describe("banner sửa/xóa (AC-11.2, AC-11.3) — phần số dư, chưa có thanh toán", () => {
  it("Bia chia 6 có Mai → Tuấn sửa chia 5 → Mai: 850.000 → 750.000, người khác +20.000; Đã hiểu → hết trên mọi máy", async () => {
    const c = await crew();
    const { bia } = await seedVungTau(c, BIA_6);

    // Mai đã xem hết thay đổi trước đó.
    const maiBefore = await viewAs(c, "Mai");
    actAs(c, "Mai");
    expect(
      (
        await markChangesSeen({
          slug: c.trip.slug,
          upToEventId: maiBefore.me!.unseenChanges!.upToEventId,
        })
      ).ok,
    ).toBe(true);
    expect((await viewAs(c, "Mai")).me!.unseenChanges).toBeNull();

    actAs(c, "Tuấn");
    const r = await updateExpense({
      slug: c.trip.slug,
      expenseId: bia,
      expectedVersion: 1,
      title: "Bia",
      amountVnd: 600_000,
      payerId: c.id["Tuấn"],
      splitMemberIds: idsOf(c, BIA_5),
    });
    expect(r).toEqual({ ok: true, data: { expenseId: bia, version: 2 } });

    const mai = await viewAs(c, "Mai");
    expect(mai.balances).toEqual(
      balancesOf(
        c,
        VUNG_TAU,
        [1_930_000, 1_580_000, -270_000, -750_000, -750_000, -870_000, -870_000],
      ),
    );
    const banner = mai.me!.unseenChanges!;
    expect(banner).toEqual({
      upToEventId: expect.any(Number),
      items: [
        {
          eventId: expect.any(Number),
          kind: "updated",
          actorId: c.id["Tuấn"],
          at: expect.any(String),
          expenseTitle: "Bia",
          amountVnd: 600_000,
          summary: "chia 6 người → chia 5 người",
          myShareBeforeVnd: 100_000,
          myShareAfterVnd: 0,
        },
      ],
      myOweBeforeVnd: 850_000,
      myOweNowVnd: 750_000,
      myPaidVnd: 0,
      others: [{ memberIds: idsOf(c, BIA_5), deltaVnd: 20_000 }],
    });
    // Chưa ai chuyển tiền → không có phần hoàn lại / trả thêm (kiểm ở slice 05).
    expect(banner.refund).toBeUndefined();
    expect(banner.extraToPayVnd).toBeUndefined();
    expect(mai.me!.dots.chiTieu).toBe(true);

    // Thảo không đổi phần nào trong lần sửa này → không có dòng Bia.
    const thao = await viewAs(c, "Thảo");
    expect((thao.me!.unseenChanges?.items ?? []).some((i) => i.kind === "updated")).toBe(false);

    // Tuấn (người sửa) không thấy banner của chính lần sửa.
    const tuan = await viewAs(c, "Tuấn");
    expect((tuan.me!.unseenChanges?.items ?? []).some((i) => i.kind === "updated")).toBe(false);

    // AC-11.3: Mai bấm "Đã hiểu" → banner mất, chấm đỏ tắt, cả trên máy thứ hai của Mai.
    actAs(c, "Mai");
    expect((await markChangesSeen({ slug: c.trip.slug, upToEventId: banner.upToEventId })).ok).toBe(
      true,
    );
    const maiSeen = await viewAs(c, "Mai");
    expect(maiSeen.me!.unseenChanges).toBeNull();
    expect(maiSeen.me!.dots.chiTieu).toBe(false);
    newDevice();
    const claim = await claimMember({
      slug: c.trip.slug,
      memberId: c.id["Mai"],
      confirmOtherDevice: true,
    });
    expect(claim.ok).toBe(true);
    const secondDevice = (await getTripView(c.trip.slug))!;
    expect(secondDevice.viewer.memberId).toBe(c.id["Mai"]);
    expect(secondDevice.me!.unseenChanges).toBeNull();
  });
});

describe("I-11 IDOR chi tiêu — id của kèo khác", () => {
  it("payerId / splitMemberIds / expenseId của kèo B trên slug kèo A → TRIP_NOT_FOUND; cookie thành viên kèo B → NOT_MEMBER; DB không đổi", async () => {
    const a = await crew(["Hùng", "Linh"]);
    const b = await crew(["Khoa", "Nam"]);
    const aExp = await addExpense(a, {
      by: "Hùng",
      title: "Homestay",
      amountVnd: 2_800_000,
      payer: "Hùng",
      split: ["Hùng", "Linh"],
    });
    const bExp = await addExpense(b, {
      by: "Khoa",
      title: "Bia",
      amountVnd: 600_000,
      payer: "Khoa",
      split: ["Khoa", "Nam"],
    });
    const fpA = await fingerprint(sql, a.trip.tripId);
    const fpB = await fingerprint(sql, b.trip.tripId);

    actAs(a, "Hùng");
    const base = {
      slug: a.trip.slug,
      title: "Cà phê",
      amountVnd: 140_000,
      payerId: a.id["Hùng"],
      splitMemberIds: idsOf(a, ["Hùng", "Linh"]),
    };
    const cases: [string, () => Promise<Result>][] = [
      ["create payerId kèo B", () => createExpense({ ...base, payerId: b.id["Khoa"] })],
      [
        "create splitMemberIds có người kèo B",
        () => createExpense({ ...base, splitMemberIds: [a.id["Hùng"], b.id["Nam"]] }),
      ],
      [
        "update expenseId kèo B",
        () => updateExpense({ ...base, expenseId: bExp, expectedVersion: 1 }),
      ],
      [
        "update khoản kèo A với payerId kèo B",
        () =>
          updateExpense({ ...base, expenseId: aExp, expectedVersion: 1, payerId: b.id["Khoa"] }),
      ],
      [
        "update khoản kèo A chia cho người kèo B",
        () =>
          updateExpense({
            ...base,
            expenseId: aExp,
            expectedVersion: 1,
            splitMemberIds: [b.id["Nam"]],
          }),
      ],
      [
        "delete expenseId kèo B",
        () => deleteExpense({ slug: a.trip.slug, expenseId: bExp, expectedVersion: 1 }),
      ],
      ["slug không tồn tại", () => createExpense({ ...base, slug: "ZZZZZZZZZZZZZZZZ" })],
    ];
    for (const [label, run] of cases) {
      expect(code(await run()), label).toBe("TRIP_NOT_FOUND");
    }

    // Cookie của thành viên kèo B (Khoa) gọi vào kèo A → NOT_MEMBER.
    actAs(b, "Khoa");
    expect(code(await createExpense(base))).toBe("NOT_MEMBER");
    expect(code(await updateExpense({ ...base, expenseId: aExp, expectedVersion: 1 }))).toBe(
      "NOT_MEMBER",
    );
    expect(
      code(await deleteExpense({ slug: a.trip.slug, expenseId: aExp, expectedVersion: 1 })),
    ).toBe("NOT_MEMBER");
    expect(code(await markChangesSeen({ slug: a.trip.slug, upToEventId: 0 }))).toBe("NOT_MEMBER");

    expect(await fingerprint(sql, a.trip.tripId)).toBe(fpA);
    expect(await fingerprint(sql, b.trip.tripId)).toBe(fpB);
  });
});
