import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { savePayoutAccount } from "@/lib/actions/accounts";
import { deleteExpense, markChangesSeen, updateExpense } from "@/lib/actions/expenses";
import { markSent, voidPayment } from "@/lib/actions/payments";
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
  type Crew,
  type Name,
} from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { cleanupTrip } from "./helpers/trips";

// Slice 05 — trả tiền (04-contracts §3.6; 05-test-plan I-9, I-10, I-12, I-15; 06-acceptance AC-13, AC-14, AC-18).
// Số liệu theo dữ liệu mẫu Vũng Tàu: Khoa nợ Hùng 870.000 ₫; Tuấn chuyển Hùng 190.000 ₫ và Linh 80.000 ₫.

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

async function vungTau(bia: readonly Name[] = BIA_5) {
  const crew = await crewByAction(sql);
  created.push(crew.trip.tripId);
  const ids = await seedVungTau(crew, bia);
  return { crew, ids };
}

type Result = { ok: boolean; error?: { code: string; message: string; details?: unknown } };
const code = (r: Result) => (r.ok ? "ok" : r.error!.code);

async function viewAs(crew: Crew, name: string) {
  actAs(crew, name);
  const view = await getTripView(crew.trip.slug);
  return view!;
}

async function saveHungAccount(crew: Crew) {
  actAs(crew, "Hùng");
  const r = await savePayoutAccount({
    slug: crew.trip.slug,
    bankBin: "970422",
    accountNumber: "0000 1111 2222",
    accountName: "Nguyễn Văn Hùng",
  });
  expect(code(r)).toBe("ok");
}

describe("markSent (I-9, AC-14)", () => {
  it("ghi đúng remainingVnd, money_version tăng 1, dòng xong", async () => {
    const { crew } = await vungTau();
    const [{ money_version: before }] = await sql<{ money_version: number }[]>`
      select money_version::int from trips where id = ${crew.trip.tripId}`;
    actAs(crew, "Khoa");
    const r = await markSent({
      slug: crew.trip.slug,
      toMemberId: crew.id["Hùng"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    expect(code(r)).toBe("ok");
    const rows = await sql<{ amount_vnd: number; method: string; recorded_by_member_id: string }[]>`
      select amount_vnd::int, method, recorded_by_member_id from payments where trip_id = ${crew.trip.tripId}`;
    expect(rows).toEqual([
      { amount_vnd: 870_000, method: "sent", recorded_by_member_id: crew.id["Khoa"] },
    ]);
    const [{ money_version: after }] = await sql<{ money_version: number }[]>`
      select money_version::int from trips where id = ${crew.trip.tripId}`;
    expect(after).toBe(before + 1);

    const view = await viewAs(crew, "Khoa");
    expect(view.me!.toPay).toEqual([]);
    const line = view.transfers.find((l) => l.fromId === crew.id["Khoa"])!;
    expect(line.remainingVnd).toBe(0);
    expect(line.lastPayment?.recordedById).toBe(crew.id["Khoa"]);
    expect(view.me!.dots.traTien).toBe(false);
  });

  it("số tiền cũ → STALE kèm số mới, DB không đổi (AC-14.3)", async () => {
    const { crew } = await vungTau();
    const fp = await fingerprint(sql, crew.trip.tripId);
    actAs(crew, "Khoa");
    const r = await markSent({
      slug: crew.trip.slug,
      toMemberId: crew.id["Hùng"],
      kind: "pay",
      expectedAmountVnd: 800_000,
    });
    expect(code(r)).toBe("STALE");
    expect(r.ok ? null : r.error.details).toEqual({ current: 870_000 });
    expect(await fingerprint(sql, crew.trip.tripId)).toBe(fp);
  });

  it("dòng đã xong hoặc không có dòng → NOTHING_TO_PAY", async () => {
    const { crew } = await vungTau();
    actAs(crew, "Khoa");
    const input = {
      slug: crew.trip.slug,
      toMemberId: crew.id["Hùng"],
      kind: "pay" as const,
      expectedAmountVnd: 870_000,
    };
    expect(code(await markSent(input))).toBe("ok");
    expect(code(await markSent(input))).toBe("NOTHING_TO_PAY");
    // Khoa không nợ Linh.
    expect(code(await markSent({ ...input, toMemberId: crew.id["Linh"] }))).toBe("NOTHING_TO_PAY");
  });

  it("Tuấn có 2 dòng: trả dòng 1 không ảnh hưởng dòng 2 (AC-13.5)", async () => {
    const { crew } = await vungTau();
    const view = await viewAs(crew, "Tuấn");
    const lines = view.me!.toPay.map((l) => [l.toId, l.remainingVnd]);
    expect(lines).toEqual([
      [crew.id["Hùng"], 190_000],
      [crew.id["Linh"], 80_000],
    ]);
    actAs(crew, "Tuấn");
    const r = await markSent({
      slug: crew.trip.slug,
      toMemberId: crew.id["Hùng"],
      kind: "pay",
      expectedAmountVnd: 190_000,
    });
    expect(code(r)).toBe("ok");
    const after = await viewAs(crew, "Tuấn");
    expect(after.me!.toPay.map((l) => l.remainingVnd)).toEqual([80_000]);
  });
});

describe("voidPayment (I-10, AC-14.2, AC-14.4)", () => {
  it("người khác người ghi → FORBIDDEN, DB không đổi; người ghi hoàn tác 2 lần → ok", async () => {
    const { crew } = await vungTau();
    actAs(crew, "Khoa");
    const r = await markSent({
      slug: crew.trip.slug,
      toMemberId: crew.id["Hùng"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    if (!r.ok) throw new Error(r.error.code);
    const paymentId = r.data.paymentId;

    const fp = await fingerprint(sql, crew.trip.tripId);
    for (const other of ["Nam", "Hùng"]) {
      actAs(crew, other);
      expect(code(await voidPayment({ slug: crew.trip.slug, paymentId }))).toBe("FORBIDDEN");
    }
    expect(await fingerprint(sql, crew.trip.tripId)).toBe(fp);

    actAs(crew, "Khoa");
    expect(code(await voidPayment({ slug: crew.trip.slug, paymentId }))).toBe("ok");
    expect(code(await voidPayment({ slug: crew.trip.slug, paymentId }))).toBe("ok");
    const rows = await sql<{ void_reason: string; voided_by_member_id: string }[]>`
      select void_reason, voided_by_member_id from payments where id = ${paymentId}`;
    expect(rows).toEqual([{ void_reason: "undo", voided_by_member_id: crew.id["Khoa"] }]);
    const events = await sql<{ kind: string }[]>`
      select kind from trip_events where trip_id = ${crew.trip.tripId} and kind = 'payment_voided'`;
    expect(events).toHaveLength(1);

    const view = await viewAs(crew, "Khoa");
    expect(view.me!.toPay.find((l) => l.toId === crew.id["Hùng"])!.remainingVnd).toBe(870_000);
  });

  it("paymentId của kèo khác → TRIP_NOT_FOUND", async () => {
    const a = await vungTau();
    const b = await vungTau();
    actAs(a.crew, "Khoa");
    const r = await markSent({
      slug: a.crew.trip.slug,
      toMemberId: a.crew.id["Hùng"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    if (!r.ok) throw new Error(r.error.code);
    actAs(b.crew, "Khoa");
    const v = await voidPayment({ slug: b.crew.trip.slug, paymentId: r.data.paymentId });
    expect(code(v)).toBe("TRIP_NOT_FOUND");
  });

  it("markSent với toMemberId của kèo khác → TRIP_NOT_FOUND, không ghi gì (I-11)", async () => {
    const a = await vungTau();
    const b = await vungTau();
    actAs(b.crew, "Khoa");
    const r = await markSent({
      slug: b.crew.trip.slug,
      toMemberId: a.crew.id["Hùng"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    expect(code(r)).toBe("TRIP_NOT_FOUND");
    const rows = await sql<{ n: number }[]>`
      select count(*)::int as n from payments where trip_id in (${a.crew.trip.tripId}, ${b.crew.trip.tripId})`;
    expect(rows[0].n).toBe(0);
  });
});

describe("getTripView — số TK (I-12, AC-12.3)", () => {
  it("người chưa chọn tên: không me, không accounts, JSON không có số TK", async () => {
    const { crew } = await vungTau();
    await saveHungAccount(crew);
    newDevice();
    const view = await getTripView(crew.trip.slug);
    expect(view!.me).toBeNull();
    expect(view!.accounts).toEqual({});
    const json = JSON.stringify(view);
    expect(json).not.toContain("000011112222");
    expect(json).not.toContain("NGUYEN VAN HUNG");
    expect(view!.members.find((m) => m.id === crew.id["Hùng"])!.hasPayoutAccount).toBe(true);
  });

  it("người nợ Hùng thấy TK Hùng; người không nợ Hùng thì không; không lộ device id", async () => {
    const { crew } = await vungTau();
    await saveHungAccount(crew);
    const khoa = await viewAs(crew, "Khoa");
    expect(khoa.accounts[crew.id["Hùng"]]).toMatchObject({
      bankName: "MB Bank",
      accountNumber: "000011112222",
      accountName: "NGUYEN VAN HUNG",
      recentWarning: null,
    });
    // Linh được nhận, không phải chuyển cho Hùng.
    const linh = await viewAs(crew, "Linh");
    expect(linh.accounts).toEqual({});
    expect(JSON.stringify(linh)).not.toContain("000011112222");
    const [{ id: deviceId }] = await sql<{ id: string }[]>`
      select device_id as id from member_devices where member_id = ${crew.id["Khoa"]}`;
    expect(JSON.stringify(khoa)).not.toContain(deviceId);
  });

  it("[Q4] Nam chỉ nợ Hùng: không thấy TK Linh; Tuấn nợ cả hai: thấy cả hai", async () => {
    const { crew } = await vungTau();
    await saveHungAccount(crew);
    actAs(crew, "Linh");
    expect(
      code(
        await savePayoutAccount({
          slug: crew.trip.slug,
          bankBin: "970422",
          accountNumber: "555566667777",
          accountName: "Tran Thi Linh",
        }),
      ),
    ).toBe("ok");
    const nam = await viewAs(crew, "Nam");
    expect(Object.keys(nam.accounts)).toEqual([crew.id["Hùng"]]);
    expect(JSON.stringify(nam)).not.toContain("555566667777");
    const tuan = await viewAs(crew, "Tuấn");
    expect(Object.keys(tuan.accounts).sort()).toEqual([crew.id["Hùng"], crew.id["Linh"]].sort());
  });

  it("trả xong cho Hùng thì không còn nhận số TK Hùng", async () => {
    const { crew } = await vungTau();
    await saveHungAccount(crew);
    actAs(crew, "Khoa");
    const r = await markSent({
      slug: crew.trip.slug,
      toMemberId: crew.id["Hùng"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    expect(code(r)).toBe("ok");
    const khoa = await viewAs(crew, "Khoa");
    expect(khoa.accounts).toEqual({});
    expect(JSON.stringify(khoa)).not.toContain("000011112222");
  });

  it("chấm đỏ Trả tiền: người nợ có; người được nợ chưa nhập TK có, nhập xong thì mất (AC-12.6)", async () => {
    const { crew } = await vungTau();
    expect((await viewAs(crew, "Khoa")).me!.dots.traTien).toBe(true);
    expect((await viewAs(crew, "Hùng")).me!.dots.traTien).toBe(true);
    await saveHungAccount(crew);
    expect((await viewAs(crew, "Hùng")).me!.dots.traTien).toBe(false);
  });

  it("breakdown của Tuấn (AC-22.3)", async () => {
    const { crew } = await vungTau();
    const b = (await viewAs(crew, "Tuấn")).me!.breakdown!;
    expect(b.totalShareVnd).toBe(870_000);
    expect(b.totalPaidVnd).toBe(600_000);
    expect(b.balanceVnd).toBe(-270_000);
  });
});

describe("Hoàn lại sau khi sửa (I-15, AC-18)", () => {
  it("I-66 xóa hết khoản chi: người phải hoàn vẫn có phần giải thích; hoàn xong chỉ còn một dòng ở cả hai máy", async () => {
    const crew = await crewByAction(sql, ["Hùng", "Khoa"]);
    created.push(crew.trip.tripId);
    const { slug } = crew.trip;
    const expenseId = await addExpense(crew, {
      by: "Hùng",
      title: "Homestay",
      amountVnd: 600_000,
      payer: "Hùng",
      split: ["Hùng", "Khoa"],
    });
    actAs(crew, "Khoa");
    const paid = { slug, toMemberId: crew.id["Hùng"], kind: "pay", expectedAmountVnd: 300_000 };
    expect(code(await markSent(paid))).toBe("ok");
    actAs(crew, "Hùng");
    expect(code(await deleteExpense({ slug, expenseId, expectedVersion: 1 }))).toBe("ok");
    const owing = (await viewAs(crew, "Hùng"))!;
    expect(owing.expenses).toEqual([]);
    expect(owing.me!.toPay).toMatchObject([{ kind: "refund", remainingVnd: 300_000 }]);
    expect(owing.me!.breakdown).toMatchObject({ items: [], balanceVnd: 0 });
    const back = { slug, toMemberId: crew.id["Khoa"], kind: "refund", expectedAmountVnd: 300_000 };
    expect(code(await markSent(back))).toBe("ok");
    for (const name of ["Hùng", "Khoa"]) {
      const view = await viewAs(crew, name);
      expect(view.transfers).toMatchObject([
        { kind: "refund", fromId: crew.id["Hùng"], toId: crew.id["Khoa"], remainingVnd: 0 },
      ]);
      expect(view.progress).toMatchObject({ doneLines: 1, totalLines: 1, totalVnd: 300_000 });
    }
  });

  it("Mai đã chuyển 850.000 → Bia chia 5 → Mai được hoàn 100.000, Hùng có dòng hoàn lại", async () => {
    const { crew, ids } = await vungTau(BIA_6);
    const mai = await viewAs(crew, "Mai");
    const line = mai.me!.toPay.find((l) => l.toId === crew.id["Hùng"])!;
    expect(line.remainingVnd).toBe(850_000);
    actAs(crew, "Mai");
    expect(
      code(
        await markSent({
          slug: crew.trip.slug,
          toMemberId: crew.id["Hùng"],
          kind: "pay",
          expectedAmountVnd: 850_000,
        }),
      ),
    ).toBe("ok");

    actAs(crew, "Tuấn");
    const u = await updateExpense({
      slug: crew.trip.slug,
      expenseId: ids.bia,
      expectedVersion: 1,
      title: "Bia",
      amountVnd: 600_000,
      payerId: crew.id["Tuấn"],
      splitMemberIds: idsOf(crew, BIA_5),
    });
    expect(code(u)).toBe("ok");

    const after = await viewAs(crew, "Mai");
    expect(after.me!.unseenChanges).not.toBeNull();
    const refund = after.me!.toReceive.find((l) => l.kind === "refund")!;
    expect(refund).toMatchObject({ fromId: crew.id["Hùng"], remainingVnd: 100_000 });
    expect(after.me!.dots.traTien).toBe(true); // Mai chưa nhập TK và được hoàn (AC-18.2)

    const hung = await viewAs(crew, "Hùng");
    const hungRefund = hung.me!.toPay.find((l) => l.kind === "refund")!;
    expect(hungRefund).toMatchObject({ toId: crew.id["Mai"], remainingVnd: 100_000 });

    // Hùng bấm "Mình đã hoàn 100.000 ₫ cho Mai" (AC-18.3).
    actAs(crew, "Hùng");
    const r = await markSent({
      slug: crew.trip.slug,
      toMemberId: crew.id["Mai"],
      kind: "refund",
      expectedAmountVnd: 100_000,
    });
    expect(code(r)).toBe("ok");
    const done = await viewAs(crew, "Hùng");
    expect(done.me!.toPay.find((l) => l.kind === "refund")).toBeUndefined();
    expect(done.transfers.find((l) => l.kind === "refund")!.remainingVnd).toBe(0);
    expect(done.progress.doneLines).toBeGreaterThanOrEqual(2);

    actAs(crew, "Mai");
    const last = after.me!.unseenChanges!;
    expect(last).toBeTruthy();
    const [{ id: maxId }] = await sql<{ id: number }[]>`
      select max(id)::int as id from trip_events where trip_id = ${crew.trip.tripId}`;
    expect(code(await markChangesSeen({ slug: crew.trip.slug, upToEventId: maxId }))).toBe("ok");
    expect((await viewAs(crew, "Mai")).me!.unseenChanges).toBeNull();
  });
});
