import { describe, expect, it } from "vitest";
import {
  bannerItemText,
  clockTime,
  expenseLine,
  historyChanges,
  joinNames,
  othersLine,
  perPersonText,
} from "@/lib/view/expense-text";

// Câu chữ tab Chi tiêu (S7, S8, P11) — so với 06-acceptance AC-10.1, AC-10.2, AC-11.2, AC-11.7.
const NAMES: Record<string, string> = {
  hung: "Hùng",
  linh: "Linh",
  tuan: "Tuấn",
  mai: "Mai",
  thao: "Thảo",
  nam: "Nam",
  khoa: "Khoa",
};
const nameOf = (id: string) => NAMES[id];
const norm = (s: string) => s.replace(/ /g, " ");
const ALL = ["hung", "linh", "tuan", "mai", "thao", "nam", "khoa"];

describe("joinNames", () => {
  it("nối tên theo tiếng Việt", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["Mai"])).toBe("Mai");
    expect(joinNames(["Mai", "Thảo"])).toBe("Mai và Thảo");
    expect(joinNames(["Hùng", "Linh", "Tuấn"])).toBe("Hùng, Linh và Tuấn");
  });
});

describe("dòng khoản chi S8", () => {
  it("AC-10.1: Bia chia 5, trừ Mai và Thảo", () => {
    const shares = ["hung", "linh", "tuan", "nam", "khoa"].map((id) => ({
      memberId: id,
      amountVnd: 120_000,
    }));
    expect(
      norm(expenseLine({ payerId: "tuan", shares, excludedIds: ["mai", "thao"] }, nameOf)),
    ).toBe("Tuấn trả · chia 5, trừ Mai và Thảo · 120.000 ₫/người");
  });

  it("AC-10.2: chia lẻ ghi rõ phần khác", () => {
    const shares = ALL.map((id) => ({ memberId: id, amountVnd: id === "tuan" ? 84_000 : 86_000 }));
    expect(norm(perPersonText(shares, nameOf))).toBe("86.000 ₫/người, Tuấn 84.000 ₫");
    expect(norm(expenseLine({ payerId: "tuan", shares, excludedIds: [] }, nameOf))).toBe(
      "Tuấn trả · chia 7 · 86.000 ₫/người, Tuấn 84.000 ₫",
    );
  });

  it("chia 1 người, chia 2 người khác nhau", () => {
    expect(norm(perPersonText([{ memberId: "hung", amountVnd: 5_000 }], nameOf))).toBe(
      "5.000 ₫/người",
    );
    expect(
      norm(
        perPersonText(
          [
            { memberId: "hung", amountVnd: 2_000 },
            { memberId: "linh", amountVnd: 1_000 },
          ],
          nameOf,
        ),
      ),
    ).toBe("2.000 ₫/người, Linh 1.000 ₫");
  });
});

describe("banner P11", () => {
  const at = "2026-11-23T14:12:00Z"; // 21:12 giờ VN
  it("giờ VN", () => {
    expect(clockTime(at)).toBe("21:12");
  });

  it("AC-11.2: sửa chia 6 → chia 5, Mai không còn bị tính", () => {
    const text = bannerItemText(
      {
        eventId: 1,
        kind: "updated",
        actorId: "tuan",
        at,
        expenseTitle: "Bia",
        amountVnd: 600_000,
        summary: "chia 6 người → chia 5 người",
        myShareBeforeVnd: 100_000,
        myShareAfterVnd: 0,
      },
      nameOf,
    );
    expect(text).toBe(
      "Tuấn vừa sửa khoản Bia (21:12): chia 6 người → chia 5 người. Bạn không còn bị tính tiền bia.",
    );
  });

  it("sửa số tiền: thêm phần của bạn trước → sau", () => {
    const text = bannerItemText(
      {
        eventId: 1,
        kind: "updated",
        actorId: "tuan",
        at,
        expenseTitle: "Bia",
        amountVnd: 700_000,
        summary: "600.000 ₫ → 700.000 ₫",
        myShareBeforeVnd: 100_000,
        myShareAfterVnd: 116_000,
      },
      nameOf,
    );
    expect(norm(text)).toBe(
      "Tuấn vừa sửa khoản Bia (21:12): 600.000 ₫ → 700.000 ₫. Phần của bạn 100.000 ₫ → 116.000 ₫.",
    );
  });

  it("sửa chỉ phần của tôi: không lặp câu", () => {
    const text = bannerItemText(
      {
        eventId: 1,
        kind: "updated",
        actorId: "tuan",
        at,
        expenseTitle: "Bia",
        amountVnd: 600_000,
        summary: "phần của bạn 0 ₫ → 100.000 ₫",
        myShareBeforeVnd: 0,
        myShareAfterVnd: 100_000,
      },
      nameOf,
    );
    expect(norm(text)).toBe("Tuấn vừa sửa khoản Bia (21:12): phần của bạn 0 ₫ → 100.000 ₫.");
  });

  it("AC-11.7: khoản mới", () => {
    const text = bannerItemText(
      {
        eventId: 2,
        kind: "created",
        actorId: "linh",
        at: "2026-11-23T13:05:00Z",
        expenseTitle: "Cà phê",
        amountVnd: 140_000,
        summary: "phần của bạn 20.000 ₫",
        myShareBeforeVnd: 0,
        myShareAfterVnd: 20_000,
      },
      nameOf,
    );
    expect(norm(text)).toBe("Linh vừa thêm khoản Cà phê 140.000 ₫ (20:05): phần của bạn 20.000 ₫.");
  });

  it("khoản bị xóa", () => {
    const text = bannerItemText(
      {
        eventId: 3,
        kind: "deleted",
        actorId: "hung",
        at,
        expenseTitle: "Bia",
        amountVnd: 600_000,
        summary: "đã xóa",
        myShareBeforeVnd: 120_000,
        myShareAfterVnd: 0,
      },
      nameOf,
    );
    expect(norm(text)).toBe(
      "Hùng vừa xóa khoản Bia 600.000 ₫ (21:12). Phần của bạn 120.000 ₫ không còn tính.",
    );
  });

  it("AC-11.2: thay đổi với người khác", () => {
    expect(
      norm(
        othersLine(
          { memberIds: ["hung", "linh", "tuan", "nam", "khoa"], deltaVnd: 20_000 },
          nameOf,
        ),
      ),
    ).toBe("Hùng, Linh, Tuấn, Nam, Khoa: mỗi người trả thêm 20.000 ₫.");
    expect(norm(othersLine({ memberIds: ["hung"], deltaVnd: -5_000 }, nameOf))).toBe(
      "Hùng: trả bớt 5.000 ₫.",
    );
  });
});

describe("lịch sử khoản chi", () => {
  const snap = (over: Partial<Parameters<typeof historyChanges>[0] & object> = {}) => ({
    title: "Bia",
    amountVnd: 600_000,
    payerId: "tuan",
    shares: ["hung", "mai"].map((id) => ({ memberId: id, amountVnd: 300_000 })),
    ...over,
  });

  it("liệt kê từng thay đổi trước → sau", () => {
    const changes = historyChanges(
      snap(),
      snap({
        title: "Bia tối",
        amountVnd: 700_000,
        payerId: "hung",
        shares: [{ memberId: "hung", amountVnd: 700_000 }],
      }),
      nameOf,
    ).map(norm);
    expect(changes).toEqual([
      "Tên: Bia → Bia tối",
      "Số tiền: 600.000 ₫ → 700.000 ₫",
      "Người trả: Tuấn → Hùng",
      "Chia cho: Hùng và Mai → Hùng",
    ]);
  });

  it("R16: đổi phân loại; bản cũ chưa có phân loại coi như không có", () => {
    expect(
      historyChanges(snap({ category: "food" }), snap({ category: "transport" }), nameOf),
    ).toEqual(["Phân loại: Ăn uống → Đi lại"]);
    expect(historyChanges(snap(), snap({ category: "fun" }), nameOf)).toEqual([
      "Phân loại: không có → Vui chơi",
    ]);
    expect(historyChanges(snap(), snap({ category: null }), nameOf)).toEqual([]);
  });

  it("thêm hoặc xóa: không có dòng trước → sau", () => {
    expect(historyChanges(null, snap(), nameOf)).toEqual([]);
    expect(historyChanges(snap(), null, nameOf)).toEqual([]);
    expect(historyChanges(snap(), snap(), nameOf)).toEqual([]);
  });

  it("số riêng (R3a): thêm, đổi, bỏ", () => {
    const fixedHung = (v: number) => [
      { memberId: "hung", amountVnd: v, fixed: true },
      { memberId: "mai", amountVnd: 600_000 - v, fixed: false },
    ];
    expect(historyChanges(snap(), snap({ shares: fixedHung(200_000) }), nameOf).map(norm)).toEqual([
      "Phần riêng của Hùng: không có → 200.000 ₫",
    ]);
    expect(
      historyChanges(
        snap({ shares: fixedHung(200_000) }),
        snap({ shares: fixedHung(250_000) }),
        nameOf,
      ).map(norm),
    ).toEqual(["Phần riêng của Hùng: 200.000 ₫ → 250.000 ₫"]);
    expect(historyChanges(snap({ shares: fixedHung(200_000) }), snap(), nameOf).map(norm)).toEqual([
      "Phần riêng của Hùng: 200.000 ₫ → không có",
    ]);
    // Bỏ hẳn người có số riêng khỏi danh sách chia: hai dòng, chia cho và số riêng.
    expect(
      historyChanges(
        snap({ shares: fixedHung(200_000) }),
        snap({ shares: [{ memberId: "mai", amountVnd: 600_000 }] }),
        nameOf,
      ).map(norm),
    ).toEqual(["Chia cho: Hùng và Mai → Mai", "Phần riêng của Hùng: 200.000 ₫ → không có"]);
  });
});
