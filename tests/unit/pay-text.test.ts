import { describe, expect, it } from "vitest";
import type { MyBreakdown, TransferLine } from "@/lib/domain/types";
import {
  accountWarningText,
  breakdownTexts,
  clockTime,
  disputeText,
  leftTexts,
} from "@/lib/view/pay-text";

// Câu chữ màn S10 (06-acceptance AC-21.2, AC-22.2, AC-22.3, AC-23.4, AC-23.6).
const NBSP = " ";
const names: Record<string, string> = { h: "Hùng", l: "Linh", t: "Tuấn", k: "Khoa" };
const nameOf = (id: string) => names[id];
const vnd = (s: string) => s.replace(/ ₫/g, `${NBSP}₫`);

const line = (over: Partial<TransferLine>): TransferLine => ({
  fromId: "k",
  toId: "h",
  kind: "pay",
  planVnd: 870_000,
  paidVnd: 0,
  remainingVnd: 870_000,
  ...over,
});

const items = (myBia: number, iPaidBia: number): MyBreakdown["items"] => [
  {
    expenseId: "1",
    title: "Homestay",
    amountVnd: 2_800_000,
    payerId: "h",
    myShareVnd: 400_000,
    iPaidVnd: 0,
  },
  {
    expenseId: "2",
    title: "Hải sản tối",
    amountVnd: 2_450_000,
    payerId: "l",
    myShareVnd: 350_000,
    iPaidVnd: 0,
  },
  {
    expenseId: "3",
    title: "Bia",
    amountVnd: 600_000,
    payerId: "t",
    myShareVnd: myBia,
    iPaidVnd: iPaidBia,
  },
];

describe("clockTime", () => {
  it("giờ Việt Nam", () => {
    expect(clockTime("2026-11-23T14:40:00Z")).toBe("21:40");
  });
});

describe("leftTexts (R4): số còn lại ở S8", () => {
  it("trả một phần, trả đủ, không liên quan", () => {
    const part = [line({ paidVnd: 500_000, remainingVnd: 370_000 })];
    expect(leftTexts(part, "k", -870_000)).toEqual([{ label: "cần trả", vnd: 370_000 }]);
    expect(leftTexts(part, "h", 870_000)).toEqual([{ label: "được nhận lại", vnd: 370_000 }]);
    expect(leftTexts(part, "l", 0)).toEqual([{ label: "không cần trả", vnd: 0 }]);
    const done = [line({ paidVnd: 870_000, remainingVnd: 0 })];
    expect(leftTexts(done, "k", -870_000)).toEqual([{ label: "đã xong", vnd: 0 }]);
  });
  it("vừa cần trả vừa được hoàn: hiện cả hai, không bù trừ thành 'đã xong'", () => {
    const lines = [
      line({ fromId: "k", toId: "l", planVnd: 100_000, remainingVnd: 100_000 }),
      line({ fromId: "h", toId: "k", kind: "refund", planVnd: 100_000, remainingVnd: 100_000 }),
    ];
    expect(leftTexts(lines, "k", -100_000)).toEqual([
      { label: "cần trả", vnd: 100_000 },
      { label: "được nhận lại", vnd: 100_000 },
    ]);
  });
});

describe("accountWarningText (AC-23.4, AC-23.6)", () => {
  it("không cảnh báo → null", () => {
    expect(accountWarningText("Hùng", null)).toBeNull();
  });
  it("vừa đổi", () => {
    expect(accountWarningText("Hùng", { reason: "changed", at: "2026-11-23T14:05:00Z" })).toBe(
      "Hùng vừa đổi tài khoản nhận tiền lúc 21:05 23/11, hãy hỏi lại Hùng trong Zalo trước khi chuyển.",
    );
  });
  it("máy mới", () => {
    expect(accountWarningText("Nam", { reason: "new_device", at: "2026-11-25T02:30:00Z" })).toBe(
      "Tài khoản nhận tiền của Nam vừa được nhập từ một máy mới lúc 09:30 25/11, hãy hỏi lại Nam trong Zalo trước khi chuyển.",
    );
  });
});

describe("disputeText (AC-21.2)", () => {
  it("có báo chưa nhận và dòng còn nợ", () => {
    const l = line({
      lastDispute: {
        at: "2026-11-23T15:00:00Z",
        amountVnd: 870_000,
        markedAt: "2026-11-23T14:40:00Z",
      },
    });
    expect(disputeText("Hùng", l)).toBe(
      "Hùng báo chưa nhận được khoản bạn đánh dấu lúc 21:40. Kiểm tra lại trong app ngân hàng rồi hỏi Hùng trong Zalo.",
    );
  });
  it("không có báo, hoặc dòng đã xong → null", () => {
    expect(disputeText("Hùng", line({}))).toBeNull();
    const done = line({
      remainingVnd: 0,
      lastDispute: { at: "2026-11-23T15:00:00Z", amountVnd: 1, markedAt: "2026-11-23T14:40:00Z" },
    });
    expect(disputeText("Hùng", done)).toBeNull();
  });
});

describe("breakdownTexts (AC-22.2, AC-22.3)", () => {
  it("Khoa: 3 khoản, chưa trả gì, chuyển cho Hùng", () => {
    const t = breakdownTexts(
      {
        items: items(120_000, 0),
        totalShareVnd: 870_000,
        totalPaidVnd: 0,
        balanceVnd: -870_000,
        netTransferredVnd: 0,
      },
      [line({})],
      nameOf,
    );
    expect(t.items).toEqual([
      vnd("Homestay 2.800.000 ₫ · Hùng trả · phần bạn 400.000 ₫"),
      vnd("Hải sản tối 2.450.000 ₫ · Linh trả · phần bạn 350.000 ₫"),
      vnd("Bia 600.000 ₫ · Tuấn trả · phần bạn 120.000 ₫"),
    ]);
    expect(t.paidLine).toBeNull();
    expect(t.totalLine).toBe(
      vnd("Tổng phần của bạn 870.000 ₫ − bạn đã trả 0 ₫ = bạn cần chuyển 870.000 ₫"),
    );
    expect(t.transferLines).toEqual([vnd("Chuyển cho Hùng 870.000 ₫")]);
  });

  it("Mai: Bia không tính bạn", () => {
    const t = breakdownTexts(
      {
        items: items(0, 0),
        totalShareVnd: 750_000,
        totalPaidVnd: 0,
        balanceVnd: -750_000,
        netTransferredVnd: 0,
      },
      [],
      nameOf,
    );
    expect(t.items[2]).toBe(vnd("Bia 600.000 ₫ · Tuấn trả · không tính bạn"));
  });

  it("Tuấn: đã trả Bia, chuyển cho 2 người và hoàn lại một người", () => {
    const t = breakdownTexts(
      {
        items: items(120_000, 600_000),
        totalShareVnd: 870_000,
        totalPaidVnd: 600_000,
        balanceVnd: -270_000,
        netTransferredVnd: 0,
      },
      [
        line({ fromId: "t", toId: "h", planVnd: 190_000, remainingVnd: 190_000 }),
        line({ fromId: "t", toId: "l", planVnd: 80_000, remainingVnd: 80_000 }),
        line({ fromId: "t", toId: "k", kind: "refund", planVnd: 5_000, remainingVnd: 5_000 }),
      ],
      nameOf,
    );
    expect(t.paidLine).toBe(vnd("Bạn đã trả: Bia 600.000 ₫"));
    expect(t.totalLine).toBe(
      vnd("Tổng phần của bạn 870.000 ₫ − bạn đã trả 600.000 ₫ = bạn cần chuyển 270.000 ₫"),
    );
    expect(t.transferLines).toEqual([
      vnd("Chuyển cho Hùng 190.000 ₫"),
      vnd("Chuyển cho Linh 80.000 ₫"),
      vnd("Khoa đã chuyển bạn 5.000 ₫ − phần Khoa phải trả bạn 0 ₫ = bạn hoàn lại Khoa 5.000 ₫"),
    ]);
  });

  it("dòng hoàn lại: người kia đã chuyển − phần họ phải trả = số bạn hoàn (AC-22.5)", () => {
    const refund = (over: Partial<TransferLine>) =>
      line({
        fromId: "h",
        toId: "k",
        kind: "refund",
        planVnd: 100_000,
        remainingVnd: 100_000,
        ...over,
      });
    const texts = (l: TransferLine, incoming: TransferLine[], items_ = items(0, 0)) =>
      breakdownTexts(
        { items: items_, totalShareVnd: 0, totalPaidVnd: 0, balanceVnd: 0, netTransferredVnd: 0 },
        [l],
        nameOf,
        incoming,
      );
    const owed = line({ planVnd: 750_000, paidVnd: 750_000, remainingVnd: 0 }); // Khoa phải trả Hùng
    const whole =
      "Khoa đã chuyển bạn 850.000 ₫ − phần Khoa phải trả bạn 750.000 ₫ = bạn hoàn lại Khoa 100.000 ₫";
    expect(texts(refund({}), [owed]).transferLines).toEqual([vnd(whole)]);
    expect(texts(refund({ paidVnd: 40_000, remainingVnd: 60_000 }), [owed]).transferLines).toEqual([
      vnd(`${whole} · đã hoàn 40.000 ₫, còn 60.000 ₫`),
    ]);
    expect(texts(refund({ paidVnd: 100_000, remainingVnd: 0 }), [owed]).transferLines).toEqual([
      vnd(`${whole} · đã hoàn đủ`),
    ]);
    // Không được vừa nói "không cần trả ai" vừa bảo hoàn lại.
    expect(texts(refund({}), [owed]).totalLine).toContain("phần chi tiêu của bạn đã đủ");
    // Xóa hết khoản chi: không còn gì để cộng, nói thẳng lý do.
    expect(texts(refund({ planVnd: 300_000, remainingVnd: 300_000 }), [], []).totalLine).toBe(
      "Các khoản chi đã xóa hết nên không ai phải trả phần nào nữa.",
    );
  });

  it("đã chuyển một phần rồi có khoản mới: ghi rõ phép trừ; chuyển đủ thì nói đã đủ (AC-22.4)", () => {
    const t = breakdownTexts(
      {
        items: [],
        totalShareVnd: 400_000,
        totalPaidVnd: 0,
        balanceVnd: -400_000,
        netTransferredVnd: 350_000,
      },
      [
        line({ planVnd: 320_000, paidVnd: 270_000, remainingVnd: 50_000 }),
        line({ toId: "l", planVnd: 80_000, paidVnd: 80_000, remainingVnd: 0 }),
      ],
      nameOf,
    );
    expect(t.transferLines).toEqual([
      vnd("Chuyển cho Hùng 320.000 ₫ − đã chuyển 270.000 ₫ = còn 50.000 ₫"),
      vnd("Chuyển cho Linh 80.000 ₫ · đã chuyển đủ"),
    ]);
    // Hùng từng chuyển ngược cho Khoa 100.000 ₫: thẻ S10 đòi 400.000 ₫ thì bảng cũng phải ra đúng số đó.
    expect(
      breakdownTexts(
        {
          items: [],
          totalShareVnd: 0,
          totalPaidVnd: 0,
          netTransferredVnd: 0,
          balanceVnd: -300_000,
        },
        [line({ planVnd: 300_000, paidVnd: 0, remainingVnd: 400_000 })],
        nameOf,
      ).transferLines,
    ).toEqual([vnd("Chuyển cho Hùng 300.000 ₫ + Hùng đã chuyển bạn 100.000 ₫ = còn 400.000 ₫")]);
  });

  it("được nhận / không cần trả", () => {
    const base = { items: items(0, 0), totalShareVnd: 0, totalPaidVnd: 0, netTransferredVnd: 0 };
    expect(breakdownTexts({ ...base, balanceVnd: 5_000 }, [], nameOf).totalLine).toContain(
      "bạn được nhận",
    );
    expect(breakdownTexts({ ...base, balanceVnd: 0 }, [], nameOf).totalLine).toContain(
      "bạn không cần trả ai",
    );
  });
});
