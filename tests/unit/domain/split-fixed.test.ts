import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatVnd as v } from "@/lib/domain/money";
import { splitEqual, splitWithFixed } from "@/lib/domain/split";
import { MEMBERS } from "../../fixtures/vung-tau";

// Slice 07 — "Nhập số riêng" (PRD R3a): vài người có số riêng, phần còn lại chia đều theo R3.
const pick = (ids: string[]) => MEMBERS.filter((m) => ids.includes(m.id));
const fixed = (o: Record<string, number>) => new Map(Object.entries(o));
const ok = (r: ReturnType<typeof splitWithFixed>) => {
  if ("error" in r) throw new Error(`không mong lỗi: ${r.error}`);
  return r;
};
const amounts = (r: ReturnType<typeof splitWithFixed>) =>
  Object.fromEntries(ok(r).shares.map((s) => [s.memberId, s.amountVnd]));

describe("splitWithFixed (PRD R3a)", () => {
  it("không có số riêng → giống hệt splitEqual, mọi dòng fixed = false", () => {
    const members = pick(["hung", "linh", "tuan"]);
    const r = ok(splitWithFixed(1_000_000, members, "hung", new Map()));
    const eq = splitEqual(1_000_000, members, "hung");
    expect(r.shares.map(({ memberId, amountVnd }) => ({ memberId, amountVnd }))).toEqual(eq.shares);
    expect(r.shares.every((s) => !s.fixed)).toBe(true);
    expect(r.roundingNote).toBe(eq.roundingNote);
  });

  it("bia: Tuấn 2 suất 200.000, còn 400.000 chia đều 4 người", () => {
    const r = splitWithFixed(
      600_000,
      pick(["hung", "linh", "tuan", "mai", "nam"]),
      "hung",
      fixed({ tuan: 200_000 }),
    );
    expect(amounts(r)).toEqual({
      hung: 100_000,
      linh: 100_000,
      tuan: 200_000,
      mai: 100_000,
      nam: 100_000,
    });
    expect(ok(r).shares.find((s) => s.memberId === "tuan")!.fixed).toBe(true);
    expect(ok(r).shares.filter((s) => s.fixed)).toHaveLength(1);
    expect(ok(r).roundingNote).toBeNull();
  });

  it("giữ thứ tự vào kèo của danh sách người chia", () => {
    const r = ok(splitWithFixed(300_000, pick(["mai", "hung"]), "hung", fixed({ mai: 100_000 })));
    expect(r.shares.map((s) => s.memberId)).toEqual(["hung", "mai"]);
  });

  it("người trả có số riêng → phần chênh làm tròn cho người vào kèo sớm nhất trong nhóm còn lại", () => {
    // 1.000.000 − 100.000 = 900.000 chia 7 người còn lại (không có Hùng) → lẻ.
    const members = pick(["hung", "linh", "tuan", "mai", "thao", "nam", "khoa"]);
    const r = ok(
      splitWithFixed(
        1_100_000,
        [...members, { id: "x", name: "X" }],
        "hung",
        fixed({ hung: 200_000 }),
      ),
    );
    const others = r.shares.filter((s) => !s.fixed);
    expect(others[0].memberId).toBe("linh");
    const base = others[1].amountVnd;
    expect(others.slice(1).every((s) => s.amountVnd === base)).toBe(true);
    expect(others[0].amountVnd).not.toBe(base);
    expect(r.roundingNote).toContain("riêng Linh");
    expect(r.shares.reduce((t, s) => t + s.amountVnd, 0)).toBe(1_100_000);
  });

  it("người trả nằm trong nhóm chia đều → người trả chịu phần chênh như R3", () => {
    const r = ok(
      splitWithFixed(
        1_000_000,
        pick(["hung", "linh", "tuan", "mai"]),
        "tuan",
        fixed({ hung: 100_000 }),
      ),
    );
    // 900.000 / 3 chia hết
    expect(r.roundingNote).toBeNull();
    const r2 = ok(
      splitWithFixed(
        1_100_000,
        pick(["hung", "linh", "tuan", "mai"]),
        "tuan",
        fixed({ hung: 100_000 }),
      ),
    );
    expect(r2.roundingNote).toContain("Tuấn (người trả)");
  });

  it("tổng số riêng lớn hơn số tiền → lỗi", () => {
    const r = splitWithFixed(
      300_000,
      pick(["hung", "linh"]),
      "hung",
      fixed({ hung: 200_000, linh: 200_000 }),
    );
    expect(r).toEqual({
      error: `Các phần đã nhập cộng lại ${v(400_000)}, nhiều hơn số tiền ${v(300_000)}.`,
    });
  });

  it("còn lại bằng 0 mà vẫn có người chia đều → lỗi nêu tên", () => {
    const r = splitWithFixed(
      300_000,
      pick(["hung", "linh", "tuan"]),
      "hung",
      fixed({ hung: 300_000 }),
    );
    expect(r).toEqual({
      error: `Các phần đã nhập vừa hết ${v(300_000)}, không còn để chia cho Linh, Tuấn. Bỏ chọn họ hoặc nhập số nhỏ hơn.`,
    });
  });

  it("mọi người đều có số riêng: tổng đúng → được; tổng lệch → lỗi nêu số còn thiếu", () => {
    const members = pick(["hung", "linh"]);
    expect(
      amounts(splitWithFixed(300_000, members, "hung", fixed({ hung: 100_000, linh: 200_000 }))),
    ).toEqual({
      hung: 100_000,
      linh: 200_000,
    });
    expect(
      splitWithFixed(300_000, members, "hung", fixed({ hung: 100_000, linh: 150_000 })),
    ).toEqual({
      error: `Các phần cộng lại phải bằng ${v(300_000)}, còn thiếu ${v(50_000)}.`,
    });
  });

  it("đầu vào sai (người ngoài danh sách, số ≤ 0, số lẻ) → ném lỗi", () => {
    const members = pick(["hung", "linh"]);
    expect(() => splitWithFixed(300_000, members, "hung", fixed({ khoa: 1_000 }))).toThrow(
      RangeError,
    );
    expect(() => splitWithFixed(300_000, members, "hung", fixed({ hung: 0 }))).toThrow(RangeError);
    expect(() => splitWithFixed(300_000, members, "hung", fixed({ hung: 1.5 }))).toThrow();
  });

  it("property (2.000 ca): tổng đúng, số riêng giữ nguyên, nhóm còn lại đúng R3", () => {
    const arb = fc
      .record({
        n: fc.integer({ min: 1, max: 20 }),
        amount: fc.integer({ min: 1_000, max: 500_000_000 }),
        payerIdx: fc.integer({ min: 0, max: 19 }),
        fixedFlags: fc.array(fc.boolean(), { minLength: 20, maxLength: 20 }),
        fixedRaw: fc.array(fc.integer({ min: 1, max: 100_000_000 }), {
          minLength: 20,
          maxLength: 20,
        }),
      })
      .map(({ n, amount, payerIdx, fixedFlags, fixedRaw }) => {
        const members = Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: `M${i}` }));
        const f = new Map<string, number>();
        members.forEach((m, i) => {
          if (fixedFlags[i]) f.set(m.id, fixedRaw[i]);
        });
        return { members, amount, payerId: `m${payerIdx}`, f };
      });
    fc.assert(
      fc.property(arb, ({ members, amount, payerId, f }) => {
        const r = splitWithFixed(amount, members, payerId, f);
        const sumFixed = [...f.values()].reduce((t, v) => t + v, 0);
        const others = members.filter((m) => !f.has(m.id));
        const rest = amount - sumFixed;
        if ("error" in r) {
          // Lỗi chỉ ở 3 ca biên đã định nghĩa.
          expect(
            rest < 0 || (others.length === 0 && rest !== 0) || (others.length > 0 && rest === 0),
          ).toBe(true);
          return;
        }
        expect(rest >= 0).toBe(true);
        expect(r.shares.map((s) => s.memberId)).toEqual(members.map((m) => m.id));
        expect(r.shares.reduce((t, s) => t + s.amountVnd, 0)).toBe(amount);
        for (const s of r.shares) {
          expect(Number.isSafeInteger(s.amountVnd) && s.amountVnd >= 0).toBe(true);
          expect(s.fixed).toBe(f.has(s.memberId));
          if (s.fixed) expect(s.amountVnd).toBe(f.get(s.memberId));
        }
        if (others.length > 0) {
          const eq = splitEqual(rest, others, payerId);
          expect(r.shares.filter((s) => !s.fixed).map((s) => s.amountVnd)).toEqual(
            eq.shares.map((s) => s.amountVnd),
          );
        }
      }),
      { numRuns: 2_000 },
    );
  });
});
