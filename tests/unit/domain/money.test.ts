import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { computeBalances } from "@/lib/domain/balances";
import { formatVnd, parseVndText, suggestAmounts } from "@/lib/domain/money";
import { splitEqual } from "@/lib/domain/split";
import { BIA, EXPENSES, HAI_SAN, HOMESTAY, MEMBERS } from "../../fixtures/vung-tau";

const NBSP = " ";
const pick = (ids: string[]) => MEMBERS.filter((m) => ids.includes(m.id));
const amounts = (r: ReturnType<typeof splitEqual>) =>
  Object.fromEntries(r.shares.map((s) => [s.memberId, s.amountVnd]));

describe("formatVnd", () => {
  it("dấu chấm nghìn và NBSP trước ₫", () => {
    expect(formatVnd(0)).toBe(`0${NBSP}₫`);
    expect(formatVnd(870_000)).toBe(`870.000${NBSP}₫`);
    expect(formatVnd(1_930_000)).toBe(`1.930.000${NBSP}₫`);
    expect(formatVnd(500_000_000)).toBe(`500.000.000${NBSP}₫`);
  });
  it("không nhận số âm, số lẻ hay số quá lớn", () => {
    expect(() => formatVnd(-1)).toThrow(RangeError);
    expect(() => formatVnd(1.5)).toThrow(RangeError);
    expect(() => formatVnd(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});

describe("suggestAmounts (AC-09.9)", () => {
  it("1–3 chữ số → nghìn, chục nghìn, trăm nghìn, không quá trần", () => {
    expect(suggestAmounts("15", 500_000_000)).toEqual([15_000, 150_000, 1_500_000]);
    expect(suggestAmounts("280", 1_000_000_000)).toEqual([280_000, 2_800_000, 28_000_000]);
    expect(suggestAmounts("20", 200_000)).toEqual([20_000, 200_000]);
    expect(suggestAmounts("9", 8_999)).toEqual([]);
  });
  it("trống, toàn 0, từ 4 chữ số hoặc có ký tự khác → không gợi ý", () => {
    for (const t of ["", "0", "000", "1500", "1.5", "-5", "abc"])
      expect(suggestAmounts(t, 500_000_000)).toEqual([]);
  });
});

describe("parseVndText (AC-09.11)", () => {
  it.each([
    ["1500000", 1_500_000],
    ["1.500.000", 1_500_000],
    ["150k", 150_000],
    ["2800K", 2_800_000],
    ["1.500k", 1_500_000],
    ["1tr5", 1_500_000],
    ["1,5tr", 1_500_000],
    ["1.25 tr", 1_250_000],
    ["2tr850", 2_850_000],
    ["3tr", 3_000_000],
    ["35k5", 35_500],
    ["870.000 ₫", 870_000],
    ["150.000đ", 150_000],
    ["2,8 triệu", 2_800_000],
    ["2 trieu 8", 2_800_000],
    ["1 Triệu".normalize("NFD"), 1_000_000],
    ["500 nghìn", 500_000],
    ["500 nghin đồng", 500_000],
    ["300 ngàn", 300_000],
    ["300ngan", 300_000],
    ["2 củ", 2_000_000],
    ["₫150.000", 150_000],
    ["2 triệu 850", 2_850_000],
    ["0", 0],
  ])("%s → %i", (text, value) => expect(parseVndText(text)).toBe(value));
  it.each([
    "",
    "-5000",
    "1,5",
    "1.5",
    "1.50.000",
    "0.500tr",
    "0.150.000",
    "1,5tr5",
    "150kk",
    "1đ5",
    "2 triệu 800 nghìn",
    "5 triệu 50",
    "5 người",
    "k",
    "abc",
    "9".repeat(20),
  ])("không hiểu %s → null, không đoán", (text) => expect(parseVndText(text)).toBeNull());
  it("đọc lại đúng số do formatVnd in ra", () => {
    fc.assert(
      fc.property(fc.nat(1_000_000_000), (n) => {
        expect(parseVndText(formatVnd(n))).toBe(n);
      }),
    );
  });
});

describe("splitEqual (PRD R3)", () => {
  it("U-S1 2.800.000 chia 7 → 7 × 400.000", () => {
    const r = splitEqual(2_800_000, MEMBERS, "hung");
    expect(r.shares.every((s) => s.amountVnd === 400_000)).toBe(true);
    expect(r.roundingNote).toBeNull();
  });

  it("U-S2 600.000 chia 5, Tuấn trả → 5 × 120.000", () => {
    const r = splitEqual(600_000, pick(["hung", "linh", "tuan", "nam", "khoa"]), "tuan");
    expect(r.shares.map((s) => s.amountVnd)).toEqual([120_000, 120_000, 120_000, 120_000, 120_000]);
    expect(r.roundingNote).toBeNull();
  });

  it("U-S3 600.000 chia 7, Tuấn trả → 6 × 86.000, Tuấn 84.000 và câu S7", () => {
    const r = splitEqual(600_000, MEMBERS, "tuan");
    expect(amounts(r)).toEqual({
      hung: 86_000,
      linh: 86_000,
      tuan: 84_000,
      mai: 86_000,
      thao: 86_000,
      nam: 86_000,
      khoa: 86_000,
    });
    expect(r.roundingNote).toBe(
      `Chia lẻ nên làm tròn đến 1.000${NBSP}₫: 86.000${NBSP}₫ mỗi người, riêng Tuấn (người trả) 84.000${NBSP}₫.`,
    );
  });

  it("U-S4 100.000 chia 3, người trả không trong danh sách → người vào sớm nhất chịu chênh", () => {
    const r = splitEqual(100_000, pick(["linh", "mai", "khoa"]), "hung");
    expect(amounts(r)).toEqual({ linh: 34_000, mai: 33_000, khoa: 33_000 });
    expect(r.roundingNote).toContain("riêng Linh 34.000");
    expect(r.roundingNote).not.toContain("người trả");
  });

  it("U-S5 15.000 chia 7, Hùng trả → 6 × 2.000, Hùng 3.000", () => {
    const r = splitEqual(15_000, MEMBERS, "hung");
    expect(amounts(r).hung).toBe(3_000);
    expect(r.shares.filter((s) => s.memberId !== "hung").every((s) => s.amountVnd === 2_000)).toBe(
      true,
    );
  });

  it("U-S6 mỗi phần dưới 1.000 ₫ → chia đến từng đồng", () => {
    const twenty = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, name: `M${i}` }));
    const exact = splitEqual(10_000, twenty, "m0");
    expect(exact.shares.every((s) => s.amountVnd === 500)).toBe(true);
    const odd = splitEqual(10_001, twenty, "m0");
    expect(odd.shares[0].amountVnd).toBe(501);
    expect(odd.shares.slice(1).every((s) => s.amountVnd === 500)).toBe(true);
    expect(odd.roundingNote).toContain("Chia lẻ đến từng đồng");
  });

  it("U-S6b làm tròn gần nhất làm phần chịu chênh âm → làm tròn xuống", () => {
    // 30.010 chia 20 = 1.500,5 → làm tròn 2.000 → người chịu chênh 30.010 − 38.000 < 0 → dùng 1.000.

    const twenty = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, name: `M${i}` }));
    const r = splitEqual(30_010, twenty, "m0");
    expect(r.shares[0].amountVnd).toBe(11_010);
    expect(r.shares.slice(1).every((s) => s.amountVnd === 1_000)).toBe(true);
  });

  it("U-S7 một người nhận toàn bộ", () => {
    expect(splitEqual(123_456, pick(["mai"]), "hung").shares).toEqual([
      { memberId: "mai", amountVnd: 123_456 },
    ]);
  });

  it("U-S8 7.500 chia 3 (chia hết, không phải bội 1.000) → 3 × 2.500, không ghi chú", () => {
    const r = splitEqual(7_500, pick(["hung", "linh", "tuan"]), "hung");
    expect(r.shares.map((s) => s.amountVnd)).toEqual([2_500, 2_500, 2_500]);
    expect(r.roundingNote).toBeNull();
  });

  it("làm tròn nửa lên: 3.000 chia 2 với số lẻ", () => {
    const r = splitEqual(3_001, pick(["hung", "linh"]), "linh");
    expect(amounts(r)).toEqual({ hung: 2_000, linh: 1_001 });
  });

  it("từ chối đầu vào sai", () => {
    expect(() => splitEqual(0, MEMBERS, "hung")).toThrow(RangeError);
    expect(() => splitEqual(1_000.5, MEMBERS, "hung")).toThrow(RangeError);
    expect(() => splitEqual(1_000, [], "hung")).toThrow(RangeError);
    expect(() => splitEqual(1_000, [MEMBERS[0], MEMBERS[0]], "hung")).toThrow(RangeError);
  });

  it("P-S1 tổng đúng, không âm, mọi phần bằng nhau trừ người chịu chênh, chênh < 1.000 × n", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1_000, max: 500_000_000 }),
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 0, max: 21 }),
        (amount, n, payerIndex) => {
          const members = Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: `M${i}` }));
          const { shares } = splitEqual(amount, members, `m${payerIndex}`);
          const values = shares.map((s) => s.amountVnd);
          expect(values.reduce((a, b) => a + b, 0)).toBe(amount);
          expect(values.every((v) => v >= 0 && Number.isSafeInteger(v))).toBe(true);
          const absorberIndex = payerIndex < n ? payerIndex : 0;
          const others = values.filter((_, i) => i !== absorberIndex);
          expect(new Set(others).size).toBeLessThanOrEqual(1);
          if (others.length > 0) {
            expect(Math.abs(values[absorberIndex] - others[0])).toBeLessThan(1_000 * n);
          }
        },
      ),
      { numRuns: 5_000 },
    );
  });
});

describe("computeBalances (PRD R4)", () => {
  it("U-B1 dữ liệu mẫu", () => {
    expect(Object.fromEntries(computeBalances(EXPENSES))).toEqual({
      hung: 1_930_000,
      linh: 1_580_000,
      tuan: -270_000,
      mai: -750_000,
      thao: -750_000,
      nam: -870_000,
      khoa: -870_000,
    });
  });

  it("U-B2 khoản đã xóa không tính (không đưa vào danh sách)", () => {
    const withoutBia = computeBalances([HOMESTAY, HAI_SAN]);
    expect(withoutBia.get("tuan")).toBe(-750_000);
    expect(withoutBia.get("mai")).toBe(-750_000);
    void BIA;
  });

  it("từ chối khoản có tổng phần chia khác số tiền", () => {
    expect(() =>
      computeBalances([{ ...BIA, shares: [{ memberId: "hung", amountVnd: 1 }] }]),
    ).toThrow(RangeError);
  });

  it("P-B1 tổng số dư luôn bằng 0", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            amount: fc.integer({ min: 1_000, max: 50_000_000 }),
            payer: fc.integer({ min: 0, max: 6 }),
            mask: fc.integer({ min: 1, max: 127 }),
          }),
          { minLength: 1, maxLength: 30 },
        ),
        (rows) => {
          const expenses = rows.map((row, i) => {
            const split = MEMBERS.filter((_, j) => row.mask & (1 << j));
            return {
              id: `e${i}`,
              title: "x",
              amountVnd: row.amount,
              payerId: MEMBERS[row.payer].id,
              shares: splitEqual(row.amount, split, MEMBERS[row.payer].id).shares,
            };
          });
          const total = [...computeBalances(expenses).values()].reduce((a, b) => a + b, 0);
          expect(total).toBe(0);
        },
      ),
      { numRuns: 5_000 },
    );
  });
});
