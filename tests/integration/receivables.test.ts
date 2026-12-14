import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disputePayment, markReceived, markSent, voidPayment } from "@/lib/actions/payments";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, addExpense, crewByAction, seedVungTau, type Crew } from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { cleanupTrip } from "./helpers/trips";

// Slice 06 — phía người được nợ (04-contracts §3.6; 05-test-plan I-22; 06-acceptance AC-15, AC-17, AC-19, AC-21).
// Dữ liệu mẫu Vũng Tàu: Hùng được nhận 1.930.000 ₫ (Nam, Khoa 870.000; Tuấn 190.000).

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

async function vungTau(): Promise<Crew> {
  const crew = await crewByAction(sql);
  created.push(crew.trip.tripId);
  await seedVungTau(crew);
  return crew;
}

type Result = { ok: boolean; error?: { code: string } };
const code = (r: Result) => (r.ok ? "ok" : r.error!.code);

async function viewAs(crew: Crew, name: string) {
  actAs(crew, name);
  return (await getTripView(crew.trip.slug))!;
}

async function sent(crew: Crew, from: string, to: string, amount: number): Promise<string> {
  actAs(crew, from);
  const r = await markSent({
    slug: crew.trip.slug,
    toMemberId: crew.id[to],
    kind: "pay",
    expectedAmountVnd: amount,
  });
  if (!r.ok) throw new Error(r.error.code);
  return r.data.paymentId;
}

describe("Bạn được nhận (AC-15.1, AC-17.1)", () => {
  it("Nam đã trả: Hùng nhận 1.930.000, đã nhận 870.000, còn 2 dòng; tiến độ đếm cả nhóm", async () => {
    const crew = await vungTau();
    await sent(crew, "Nam", "Hùng", 870_000);
    await sent(crew, "Mai", "Linh", 750_000);
    const hung = await viewAs(crew, "Hùng");
    expect(hung.me!.receivingTotalVnd).toBe(1_930_000);
    expect(hung.me!.receivedVnd).toBe(870_000);
    const unpaid = hung.me!.toReceive.filter((l) => l.remainingVnd > 0).map((l) => l.fromId);
    expect(unpaid.sort()).toEqual([crew.id["Khoa"], crew.id["Tuấn"]].sort());
    expect(hung.progress).toEqual({
      doneLines: 2,
      totalLines: 6,
      paidVnd: 1_620_000,
      totalVnd: 3_510_000,
    });
  });
});

describe("markReceived (US-19, AC-19.1)", () => {
  it("Hùng đánh dấu đã nhận của Khoa → dòng xong, method received; Hùng hoàn tác được, Khoa thì không", async () => {
    const crew = await vungTau();
    actAs(crew, "Hùng");
    const r = await markReceived({
      slug: crew.trip.slug,
      fromMemberId: crew.id["Khoa"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    expect(code(r)).toBe("ok");
    if (!r.ok) return;
    const [row] = await sql<
      { method: string; recorded_by_member_id: string; from_member_id: string }[]
    >`
      select method, recorded_by_member_id, from_member_id from payments where id = ${r.data.paymentId}`;
    expect(row).toEqual({
      method: "received",
      recorded_by_member_id: crew.id["Hùng"],
      from_member_id: crew.id["Khoa"],
    });
    const khoa = await viewAs(crew, "Khoa");
    expect(khoa.me!.toPay).toEqual([]);

    actAs(crew, "Khoa");
    expect(code(await voidPayment({ slug: crew.trip.slug, paymentId: r.data.paymentId }))).toBe(
      "FORBIDDEN",
    );
    actAs(crew, "Hùng");
    expect(code(await voidPayment({ slug: crew.trip.slug, paymentId: r.data.paymentId }))).toBe(
      "ok",
    );
    expect((await viewAs(crew, "Khoa")).me!.toPay[0].remainingVnd).toBe(870_000);
  });

  it("người không nhận trên dòng → NOTHING_TO_PAY; số cũ → STALE", async () => {
    const crew = await vungTau();
    actAs(crew, "Linh");
    const input = {
      slug: crew.trip.slug,
      fromMemberId: crew.id["Khoa"],
      kind: "pay" as const,
      expectedAmountVnd: 870_000,
    };
    expect(code(await markReceived(input))).toBe("NOTHING_TO_PAY");
    actAs(crew, "Hùng");
    expect(code(await markReceived({ ...input, expectedAmountVnd: 800_000 }))).toBe("STALE");
  });
});

describe("disputePayment (I-22, AC-21)", () => {
  it("Hùng báo chưa nhận → disputed, Khoa thấy lại dòng và lastDispute; tiến độ giảm", async () => {
    const crew = await vungTau();
    const paymentId = await sent(crew, "Khoa", "Hùng", 870_000);
    const before = (await viewAs(crew, "Hùng")).progress.doneLines;

    // Nam (không phải người nhận) và Khoa (người trả) → FORBIDDEN, DB không đổi.
    const fp = await fingerprint(sql, crew.trip.tripId);
    for (const who of ["Nam", "Khoa"]) {
      actAs(crew, who);
      expect(code(await disputePayment({ slug: crew.trip.slug, paymentId }))).toBe("FORBIDDEN");
    }
    expect(await fingerprint(sql, crew.trip.tripId)).toBe(fp);

    actAs(crew, "Hùng");
    expect(code(await disputePayment({ slug: crew.trip.slug, paymentId }))).toBe("ok");
    const [row] = await sql<{ void_reason: string }[]>`
      select void_reason from payments where id = ${paymentId}`;
    expect(row.void_reason).toBe("disputed");

    const khoa = await viewAs(crew, "Khoa");
    const line = khoa.me!.toPay.find((l) => l.toId === crew.id["Hùng"])!;
    expect(line.remainingVnd).toBe(870_000);
    expect(line.lastDispute).toMatchObject({ amountVnd: 870_000 });
    expect(khoa.progress.doneLines).toBe(before - 1);
    expect(khoa.activity.some((a) => a.kind === "payment_disputed")).toBe(true);

    // Gọi lại → ok, không thêm event.
    actAs(crew, "Hùng");
    expect(code(await disputePayment({ slug: crew.trip.slug, paymentId }))).toBe("ok");
    const events = await sql<{ n: number }[]>`
      select count(*)::int as n from trip_events where trip_id = ${crew.trip.tripId} and kind = 'payment_disputed'`;
    expect(events[0].n).toBe(1);
  });

  it("dòng trả một phần (có khoản mới sau khi Khoa chuyển): lastPayment giữ số của riêng lần đó, dispute được", async () => {
    const crew = await vungTau();
    const paymentId = await sent(crew, "Khoa", "Hùng", 870_000);
    await addExpense(crew, {
      by: "Hùng",
      title: "Cà phê",
      amountVnd: 140_000,
      payer: "Hùng",
      split: ["Hùng", "Khoa"],
    });
    const hung = await viewAs(crew, "Hùng");
    const line = hung.me!.toReceive.find((l) => l.fromId === crew.id["Khoa"])!;
    expect(line.remainingVnd).toBe(70_000);
    expect(line.paidVnd).toBe(870_000);
    expect(line.lastPayment).toMatchObject({ id: paymentId, method: "sent", amountVnd: 870_000 });
    actAs(crew, "Hùng");
    expect(code(await disputePayment({ slug: crew.trip.slug, paymentId }))).toBe("ok");
  });

  it("lần 'Đã nhận' do chính Hùng đánh dấu → FORBIDDEN (AC-21.3)", async () => {
    const crew = await vungTau();
    actAs(crew, "Hùng");
    const r = await markReceived({
      slug: crew.trip.slug,
      fromMemberId: crew.id["Khoa"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    if (!r.ok) throw new Error(r.error.code);
    expect(code(await disputePayment({ slug: crew.trip.slug, paymentId: r.data.paymentId }))).toBe(
      "FORBIDDEN",
    );
  });

  it("paymentId kèo khác → TRIP_NOT_FOUND (I-11)", async () => {
    const a = await vungTau();
    const b = await vungTau();
    const paymentId = await sent(a, "Khoa", "Hùng", 870_000);
    actAs(b, "Hùng");
    expect(code(await disputePayment({ slug: b.trip.slug, paymentId }))).toBe("TRIP_NOT_FOUND");
    actAs(b, "Hùng");
    const r = await markReceived({
      slug: b.trip.slug,
      fromMemberId: a.id["Khoa"],
      kind: "pay",
      expectedAmountVnd: 870_000,
    });
    expect(code(r)).toBe("TRIP_NOT_FOUND");
  });
});
