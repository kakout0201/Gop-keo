import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { computeBalances } from "@/lib/domain/balances";
import { buildChangesBanner, type ExpenseEvent, type ExpenseSnapshot } from "@/lib/domain/changes";
import { explainMyShare } from "@/lib/domain/explain";
import { splitEqual } from "@/lib/domain/split";
import { planTransfers } from "@/lib/domain/transfers";
import type { Expense } from "@/lib/domain/types";
import { BIA, BIA_CHIA_6, EXPENSES, JOIN_ORDER, MEMBERS, pay } from "../../fixtures/vung-tau";

const NBSP = " ";
const snap = (e: Expense): ExpenseSnapshot => ({
  title: e.title,
  amountVnd: e.amountVnd,
  payerId: e.payerId,
  shares: e.shares,
});

describe("explainMyShare (US-22)", () => {
  it("Khoa: 400.000 + 350.000 + 120.000 = 870.000, đã trả 0", () => {
    const r = explainMyShare("khoa", EXPENSES, []);
    expect(r.items.map((i) => [i.title, i.myShareVnd, i.iPaidVnd])).toEqual([
      ["Homestay", 400_000, 0],
      ["Hải sản tối", 350_000, 0],
      ["Bia", 120_000, 0],
    ]);
    expect(r).toMatchObject({
      totalShareVnd: 870_000,
      totalPaidVnd: 0,
      balanceVnd: -870_000,
      netTransferredVnd: 0,
    });
  });
  it("Mai: Bia không tính", () => {
    expect(
      explainMyShare("mai", EXPENSES, []).items.find((i) => i.expenseId === "bia")?.myShareVnd,
    ).toBe(0);
  });
  it("Tuấn: đã trả Bia 600.000 → số dư −270.000; đã chuyển ròng tính lần chưa hủy", () => {
    const r = explainMyShare("tuan", EXPENSES, [
      pay("tuan", "hung", 190_000),
      pay("tuan", "linh", 80_000, { voidedAt: "2026-11-24T00:00:00.000Z", voidReason: "undo" }),
      pay("linh", "tuan", 5_000),
    ]);
    expect(r).toMatchObject({
      totalShareVnd: 870_000,
      totalPaidVnd: 600_000,
      balanceVnd: -270_000,
      netTransferredVnd: 185_000,
    });
  });
  it("property: balanceVnd = số dư của computeBalances", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), (i) => {
        const id = MEMBERS[i].id;
        expect(explainMyShare(id, EXPENSES, []).balanceVnd).toBe(computeBalances(EXPENSES).get(id));
      }),
    );
  });
});

describe("buildChangesBanner (PRD R10, P11)", () => {
  const AFTER = EXPENSES; // Bia chia 5
  const linesAfter = (payments = [pay("mai", "hung", 850_000)]) =>
    planTransfers({ balances: computeBalances(AFTER), payments, joinOrder: JOIN_ORDER });
  const biaEdit: ExpenseEvent = {
    id: 10,
    expenseId: "bia",
    kind: "expense_updated",
    actorId: "tuan",
    at: "2026-11-23T14:12:00.000Z",
    before: snap(BIA_CHIA_6),
    after: snap(BIA),
  };

  it("ca P11: Mai thấy trước 850.000 / sau 750.000, đã chuyển 850.000, Hùng hoàn 100.000, người khác +20.000", () => {
    const payments = [pay("mai", "hung", 850_000)];
    const banner = buildChangesBanner({
      me: "mai",
      myBalanceNowVnd: computeBalances(AFTER).get("mai") ?? 0,
      events: [biaEdit],
      seenUpToId: 0,
      lines: linesAfter(payments),
      payments,
      joinOrder: JOIN_ORDER,
    });
    expect(banner).toMatchObject({
      upToEventId: 10,
      myOweBeforeVnd: 850_000,
      myOweNowVnd: 750_000,
      myPaidVnd: 850_000,
      refund: { fromId: "hung", amountVnd: 100_000 },
      others: [{ memberIds: ["hung", "linh", "tuan", "nam", "khoa"], deltaVnd: 20_000 }],
    });
    expect(banner?.items).toEqual([
      {
        eventId: 10,
        kind: "updated",
        actorId: "tuan",
        at: "2026-11-23T14:12:00.000Z",
        expenseTitle: "Bia",
        amountVnd: 600_000,
        summary: "chia 6 người → chia 5 người",
        myShareBeforeVnd: 100_000,
        myShareAfterVnd: 0,
      },
    ]);
    expect(banner?.extraToPayVnd).toBeUndefined();
  });

  it("I-24/AC-11.7: khoản mới do người khác ghi → Khoa thấy; Linh (người ghi) và người không bị tính không thấy", () => {
    const shares = splitEqual(140_000, MEMBERS, "linh").shares;
    const coffee: Expense = {
      id: "cafe",
      title: "Cà phê",
      amountVnd: 140_000,
      payerId: "linh",
      shares,
    };
    const created: ExpenseEvent = {
      id: 11,
      expenseId: "cafe",
      kind: "expense_created",
      actorId: "linh",
      at: "2026-11-23T13:05:00.000Z",
      before: null,
      after: snap(coffee),
    };
    const all = [...EXPENSES, coffee];
    const args = (me: string) => ({
      me,
      myBalanceNowVnd: computeBalances(all).get(me) ?? 0,
      events: [created],
      seenUpToId: 10,
      lines: planTransfers({ balances: computeBalances(all), payments: [], joinOrder: JOIN_ORDER }),
      payments: [],
      joinOrder: JOIN_ORDER,
    });
    const khoa = buildChangesBanner(args("khoa"));
    expect(khoa?.items[0]).toMatchObject({
      kind: "created",
      summary: `phần của bạn 20.000${NBSP}₫`,
      myShareBeforeVnd: 0,
      myShareAfterVnd: 20_000,
    });
    expect(khoa?.myOweNowVnd).toBe(890_000);
    expect(khoa?.others).toEqual([]); // khoản mới không in "Hùng: trả thêm…" (AC-11.8)
    const mixed = buildChangesBanner({ ...args("mai"), seenUpToId: 0, events: [biaEdit, created] });
    expect(mixed?.others).toEqual([
      { memberIds: ["hung", "linh", "tuan", "nam", "khoa"], deltaVnd: 20_000 },
    ]);
    // Thêm rồi xóa khi chưa "Đã hiểu": thay đổi thật bằng 0, không in "trả bớt".
    const removed: ExpenseEvent = {
      ...created,
      id: 12,
      kind: "expense_deleted",
      before: created.after,
      after: null,
    };
    expect(buildChangesBanner({ ...args("khoa"), events: [created, removed] })?.others).toEqual([]);
    expect(buildChangesBanner(args("linh"))).toBeNull();
    const onlySome = {
      ...created,
      after: { ...created.after!, shares: shares.filter((s) => s.memberId !== "mai") },
    };
    expect(buildChangesBanner({ ...args("mai"), events: [onlySome] })).toBeNull();
  });

  it("người trả thấy banner khi người khác ghi khoản mình trả", () => {
    const created: ExpenseEvent = {
      id: 12,
      expenseId: "xang",
      kind: "expense_created",
      actorId: "linh",
      at: "2026-11-23T13:00:00.000Z",
      before: null,
      after: {
        title: "Xăng",
        amountVnd: 200_000,
        payerId: "hung",
        shares: [{ memberId: "linh", amountVnd: 200_000 }],
      },
    };
    const banner = buildChangesBanner({
      me: "hung",
      myBalanceNowVnd: 2_130_000,
      events: [created],
      seenUpToId: 0,
      lines: [],
      payments: [],
      joinOrder: JOIN_ORDER,
    });
    expect(banner?.items[0].summary).toBe(`phần của bạn 0${NBSP}₫`);
  });

  it("đã đọc hết (seenUpToId) hoặc chỉ có thay đổi của chính mình → không có banner", () => {
    const base = {
      me: "mai",
      myBalanceNowVnd: -750_000,
      lines: linesAfter(),
      payments: [],
      joinOrder: JOIN_ORDER,
    };
    expect(buildChangesBanner({ ...base, events: [biaEdit], seenUpToId: 10 })).toBeNull();
    expect(
      buildChangesBanner({ ...base, events: [{ ...biaEdit, actorId: "mai" }], seenUpToId: 0 }),
    ).toBeNull();
  });

  it("tóm tắt: xóa, đổi số tiền, đổi người trả, đổi phần; nhiều thay đổi mới nhất trước; trả thêm", () => {
    const deleted: ExpenseEvent = {
      ...biaEdit,
      id: 20,
      kind: "expense_deleted",
      before: snap(BIA),
      after: null,
    };
    const amount: ExpenseEvent = {
      ...biaEdit,
      id: 21,
      before: snap(BIA),
      after: {
        ...snap(BIA),
        amountVnd: 700_000,
        shares: BIA.shares.map((s) => ({ ...s, amountVnd: 140_000 })),
      },
    };
    const payer: ExpenseEvent = {
      ...biaEdit,
      id: 22,
      before: snap(BIA),
      after: { ...snap(BIA), payerId: "khoa" },
    };
    const share: ExpenseEvent = {
      ...biaEdit,
      id: 23,
      before: snap(BIA),
      after: {
        ...snap(BIA),
        shares: [
          { memberId: "hung", amountVnd: 200_000 },
          { memberId: "linh", amountVnd: 100_000 },
          { memberId: "tuan", amountVnd: 100_000 },
          { memberId: "nam", amountVnd: 100_000 },
          { memberId: "khoa", amountVnd: 100_000 },
        ],
      },
    };
    const banner = buildChangesBanner({
      me: "khoa",
      myBalanceNowVnd: -900_000,
      events: [deleted, amount, payer, share],
      seenUpToId: 0,
      lines: [
        {
          fromId: "khoa",
          toId: "hung",
          kind: "pay",
          planVnd: 900_000,
          paidVnd: 870_000,
          remainingVnd: 30_000,
        },
      ],
      payments: [pay("khoa", "hung", 870_000)],
      joinOrder: JOIN_ORDER,
    });
    expect(banner?.items.map((i) => i.summary)).toEqual([
      `phần của bạn 120.000${NBSP}₫ → 100.000${NBSP}₫`,
      "đổi người trả",
      `600.000${NBSP}₫ → 700.000${NBSP}₫`,
      "đã xóa",
    ]);
    expect(banner?.extraToPayVnd).toBe(30_000);
  });
});

describe("buildChangesBanner — nhánh phụ", () => {
  it("người có phần không đổi không vào 'others'; lần chuyển đã hủy và tiền nhận về được tính đúng; thành viên lạ xếp cuối", () => {
    const event: ExpenseEvent = {
      id: 30,
      expenseId: "taxi",
      kind: "expense_updated",
      actorId: "hung",
      at: "2026-11-23T10:00:00.000Z",
      before: {
        title: "Taxi",
        amountVnd: 300_000,
        payerId: "hung",
        shares: [
          { memberId: "mai", amountVnd: 100_000 },
          { memberId: "nam", amountVnd: 100_000 },
          { memberId: "khach", amountVnd: 100_000 },
        ],
      },
      after: {
        title: "Taxi",
        amountVnd: 400_000,
        payerId: "hung",
        shares: [
          { memberId: "mai", amountVnd: 200_000 },
          { memberId: "nam", amountVnd: 100_000 },
          { memberId: "khach", amountVnd: 100_000 },
        ],
      },
    };
    const banner = buildChangesBanner({
      me: "mai",
      myBalanceNowVnd: -200_000,
      events: [event],
      seenUpToId: 0,
      lines: [],
      payments: [
        pay("mai", "hung", 50_000, { voidedAt: "2026-11-23T11:00:00.000Z", voidReason: "undo" }),
        pay("hung", "mai", 20_000),
      ],
      joinOrder: JOIN_ORDER,
    });
    expect(banner?.others).toEqual([]);
    expect(banner?.myPaidVnd).toBe(-20_000);
    const two = buildChangesBanner({
      me: "nam",
      myBalanceNowVnd: -50_000,
      events: [
        {
          ...event,
          after: {
            ...event.after!,
            shares: [
              { memberId: "mai", amountVnd: 150_000 },
              { memberId: "nam", amountVnd: 50_000 },
              { memberId: "khach", amountVnd: 150_000 },
            ],
          },
        },
      ],
      seenUpToId: 0,
      lines: [],
      payments: [],
      joinOrder: JOIN_ORDER,
    });
    expect(two?.others[0].memberIds).toEqual(["mai", "khach"]);
  });
});
