import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { computeBalances } from "@/lib/domain/balances";
import { progress } from "@/lib/domain/progress";
import { splitEqual } from "@/lib/domain/split";
import { planTransfers } from "@/lib/domain/transfers";
import type { MemberId, Payment, TransferLine } from "@/lib/domain/types";
import {
  BIA_CHIA_6,
  EXPENSES,
  HAI_SAN,
  HOMESTAY,
  JOIN_ORDER,
  MEMBERS,
  pay,
} from "../../fixtures/vung-tau";

const plan = (payments: Payment[] = [], expenses = EXPENSES) =>
  planTransfers({ balances: computeBalances(expenses), payments, joinOrder: JOIN_ORDER });

const brief = (lines: TransferLine[]) =>
  lines.map((l) => `${l.kind} ${l.fromId}→${l.toId} ${l.planVnd} còn ${l.remainingVnd}`);

const SAMPLE_PLAN = [
  "pay tuan→hung 190000 còn 190000",
  "pay tuan→linh 80000 còn 80000",
  "pay mai→linh 750000 còn 750000",
  "pay thao→linh 750000 còn 750000",
  "pay nam→hung 870000 còn 870000",
  "pay khoa→hung 870000 còn 870000",
];

describe("planTransfers (PRD R5, kiến trúc D4)", () => {
  it("U-T1 dữ liệu mẫu, chưa ai trả → đúng 6 lần chuyển như prototype", () => {
    expect(brief(plan())).toEqual(SAMPLE_PLAN);
  });

  it("U-T2 Nam trả Hùng, Mai trả Linh → 2 dòng xong, 4 dòng còn lại không đổi", () => {
    const lines = plan([pay("nam", "hung", 870_000), pay("mai", "linh", 750_000)]);
    expect(brief(lines)).toEqual([
      "pay tuan→hung 190000 còn 190000",
      "pay tuan→linh 80000 còn 80000",
      "pay mai→linh 750000 còn 0",
      "pay thao→linh 750000 còn 750000",
      "pay nam→hung 870000 còn 0",
      "pay khoa→hung 870000 còn 870000",
    ]);
    expect(progress(lines)).toEqual({
      doneLines: 2,
      totalLines: 6,
      paidVnd: 1_620_000,
      totalVnd: 3_510_000,
    });
  });

  it("U-T3 Tuấn trả Hùng 190.000 → Tuấn→Linh vẫn 80.000, các dòng khác không đổi", () => {
    const lines = plan([pay("tuan", "hung", 190_000)]);
    expect(brief(lines)).toEqual(
      SAMPLE_PLAN.map((s) => s.replace("tuan→hung 190000 còn 190000", "tuan→hung 190000 còn 0")),
    );
  });

  it("U-T4 Bia chia 6 → Mai trả Hùng 850.000 → sửa Bia chia 5 → Hùng hoàn lại Mai 100.000", () => {
    const before = plan([], [HOMESTAY, HAI_SAN, BIA_CHIA_6]);
    const maiLine = before.find((l) => l.fromId === "mai");
    expect(maiLine).toMatchObject({ toId: "hung", planVnd: 850_000 });
    const after = plan([pay("mai", "hung", 850_000)]);
    const refund = after.filter((l) => l.kind === "refund");
    expect(refund).toEqual([
      expect.objectContaining({
        fromId: "hung",
        toId: "mai",
        planVnd: 100_000,
        remainingVnd: 100_000,
      }),
    ]);
    expect(after.find((l) => l.kind === "pay" && l.fromId === "mai")).toMatchObject({
      toId: "hung",
      planVnd: 750_000,
      remainingVnd: 0,
    });
    // Hùng hoàn xong → dòng hoàn lại xong, vẫn được tính trong tiến độ.
    const settled = plan([pay("mai", "hung", 850_000), pay("hung", "mai", 100_000)]);
    expect(settled.find((l) => l.kind === "refund")).toMatchObject({
      remainingVnd: 0,
      paidVnd: 100_000,
    });
    expect(progress(settled).doneLines).toBe(2);
  });

  it("U-T5 không ai nợ ai → không có dòng nào", () => {
    // Mỗi người trả một khoản 700.000 chia đều 7 → ai cũng trả bằng phần của mình.
    const balances = computeBalances(
      MEMBERS.map((m) => ({
        id: `e-${m.id}`,
        title: "x",
        amountVnd: 700_000,
        payerId: m.id,
        shares: splitEqual(700_000, MEMBERS, m.id).shares,
      })),
    );
    const lines = planTransfers({ balances, payments: [], joinOrder: JOIN_ORDER });
    expect(lines).toEqual([]);
    expect(progress(lines)).toEqual({ doneLines: 0, totalLines: 0, paidVnd: 0, totalVnd: 0 });
  });

  it("U-T6 trả rồi hoàn tác → như chưa trả", () => {
    const voided = pay("nam", "hung", 870_000, {
      voidedAt: "2026-11-23T15:00:00.000Z",
      voidReason: "undo",
      voidedById: "nam",
    });
    expect(brief(plan([voided]))).toEqual(SAMPLE_PLAN);
  });

  it("U-T7 nợ bằng nhau → người vào kèo trước được xếp trước (Nam trước Khoa)", () => {
    const lines = plan();
    const namIndex = lines.findIndex((l) => l.fromId === "nam");
    const khoaIndex = lines.findIndex((l) => l.fromId === "khoa");
    expect(namIndex).toBeLessThan(khoaIndex);
  });

  it("U-T8 người đã chuyển rồi trở thành người được nợ → hoàn lại toàn bộ số đã chuyển", () => {
    // Tuấn chuyển Hùng 190.000, sau đó Tuấn được ghi thêm khoản 1.000.000 do Tuấn trả, chia 7.
    const extra = {
      id: "xe",
      title: "Xe",
      amountVnd: 1_400_000,
      payerId: "tuan",
      shares: MEMBERS.map((m) => ({ memberId: m.id, amountVnd: 200_000 })),
    };
    const balances = computeBalances([...EXPENSES, extra]);
    expect(balances.get("tuan")).toBeGreaterThan(0);
    const lines = planTransfers({
      balances,
      payments: [pay("tuan", "hung", 190_000)],
      joinOrder: JOIN_ORDER,
    });
    expect(lines).toContainEqual(
      expect.objectContaining({
        kind: "refund",
        fromId: "hung",
        toId: "tuan",
        remainingVnd: 190_000,
      }),
    );
    expect(lines.some((l) => l.toId === "tuan" && l.kind === "pay")).toBe(true);
  });

  it("lastPayment và lastDispute theo chiều của dòng", () => {
    const marked = pay("khoa", "hung", 870_000, { createdAt: "2026-11-23T14:40:00.000Z" });
    const disputed = {
      ...marked,
      voidedAt: "2026-11-23T16:00:00.000Z",
      voidReason: "disputed" as const,
      voidedById: "hung",
    };
    const line = plan([disputed]).find((l) => l.fromId === "khoa");
    expect(line).toMatchObject({ remainingVnd: 870_000 });
    expect(line?.lastPayment).toBeUndefined();
    expect(line?.lastDispute).toEqual({
      at: "2026-11-23T16:00:00.000Z",
      amountVnd: 870_000,
      markedAt: "2026-11-23T14:40:00.000Z",
    });
    const again = pay("khoa", "hung", 870_000, { createdAt: "2026-11-23T17:00:00.000Z" });
    const line2 = plan([disputed, again]).find((l) => l.fromId === "khoa");
    expect(line2?.lastDispute).toBeUndefined();
    expect(line2?.lastPayment).toMatchObject({ id: again.id, method: "sent", amountVnd: 870_000 });
  });

  it("chuyển ngược chiều làm người nợ nợ thêm", () => {
    const line = plan([pay("hung", "khoa", 50_000)]).find(
      (l) => l.kind === "pay" && l.fromId === "khoa",
    );
    expect(line).toMatchObject({ planVnd: 870_000, remainingVnd: 920_000, paidVnd: 0 });
  });

  it("chuyển cho người không liên quan → được hoàn lại", () => {
    const lines = plan([pay("mai", "khoa", 10_000)]);
    expect(lines).toContainEqual(
      expect.objectContaining({
        kind: "refund",
        fromId: "khoa",
        toId: "mai",
        remainingVnd: 10_000,
      }),
    );
  });

  it("U-T9 xóa hết khoản chi, đã hoàn đủ → đúng một dòng hoàn lại, theo chiều chuyển xảy ra trước", () => {
    const at = (p: Payment, minute: number): Payment => ({
      ...p,
      createdAt: `2026-11-23T10:0${minute}:00.000Z`,
    });
    const run = (toHung: number, toKhoa: number) =>
      plan(
        [at(pay("khoa", "hung", 300_000), toHung), at(pay("hung", "khoa", 300_000), toKhoa)],
        [],
      );
    // Khoa chuyển trước, Hùng hoàn sau.
    const lines = run(1, 2);
    expect(brief(lines)).toEqual(["refund hung→khoa 300000 còn 0"]);
    expect(progress(lines)).toMatchObject({ doneLines: 1, totalLines: 1, totalVnd: 300_000 });
    // Hùng chuyển trước, Khoa hoàn sau.
    expect(brief(run(2, 1))).toEqual(["refund khoa→hung 300000 còn 0"]);
    // Cùng thời điểm: người vào kèo trước coi là chuyển trước.
    expect(brief(run(1, 1))).toEqual(["refund khoa→hung 300000 còn 0"]);
  });

  it("từ chối số dư không cân hoặc thiếu thứ tự vào kèo", () => {
    expect(() =>
      planTransfers({ balances: new Map([["hung", 1]]), payments: [], joinOrder: JOIN_ORDER }),
    ).toThrow(RangeError);
    expect(() =>
      planTransfers({
        balances: new Map([
          ["x", 5],
          ["hung", -5],
        ]),
        payments: [],
        joinOrder: JOIN_ORDER,
      }),
    ).toThrow(RangeError);
  });
});

// Sinh kèo ngẫu nhiên: 2–20 người, 1–30 khoản, các lần chuyển ngẫu nhiên.
const scenario = fc.integer({ min: 2, max: 20 }).chain((n) =>
  fc.record({
    n: fc.constant(n),
    expenses: fc.array(
      fc.record({
        amount: fc.integer({ min: 1_000, max: 20_000_000 }),
        payer: fc.integer({ min: 0, max: n - 1 }),
        mask: fc.integer({ min: 1, max: 2 ** n - 1 }),
      }),
      { minLength: 1, maxLength: 30 },
    ),
    payments: fc.array(
      fc.record({
        from: fc.integer({ min: 0, max: n - 1 }),
        to: fc.integer({ min: 0, max: n - 1 }),
        amount: fc.integer({ min: 1, max: 5_000_000 }),
        voided: fc.boolean(),
      }),
      { maxLength: 15 },
    ),
  }),
);

type Scenario = typeof scenario extends fc.Arbitrary<infer T> ? T : never;

function build(s: Scenario) {
  const members = Array.from({ length: s.n }, (_, i) => ({
    id: `m${i}`,
    name: `M${i}`,
    joinOrder: i + 1,
  }));
  const joinOrder = new Map(members.map((m) => [m.id, m.joinOrder]));
  const expenses = s.expenses.map((e, i) => ({
    id: `e${i}`,
    title: "x",
    amountVnd: e.amount,
    payerId: members[e.payer].id,
    shares: splitEqual(
      e.amount,
      members.filter((_, j) => e.mask & (1 << j)),
      members[e.payer].id,
    ).shares,
  }));
  const payments: Payment[] = s.payments
    .filter((p) => p.from !== p.to)
    .map((p, i) => ({
      id: `p${i}`,
      fromId: members[p.from].id,
      toId: members[p.to].id,
      amountVnd: p.amount,
      method: "sent",
      recordedById: members[p.from].id,
      createdAt: `2026-11-23T10:${String(i).padStart(2, "0")}:00.000Z`,
      voidedAt: p.voided ? "2026-11-24T00:00:00.000Z" : null,
      voidReason: p.voided ? "undo" : null,
    }));
  return { members, joinOrder, balances: computeBalances(expenses), payments };
}

describe("planTransfers — property test", () => {
  it("P-T1 mỗi người: Σ nhận − Σ chuyển theo các dòng = số dư − đã chuyển ròng", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const { members, joinOrder, balances, payments } = build(s);
        const lines = planTransfers({ balances, payments, joinOrder });
        for (const m of members) {
          const receive = lines
            .filter((l) => l.toId === m.id)
            .reduce((a, l) => a + l.remainingVnd, 0);
          const give = lines
            .filter((l) => l.fromId === m.id)
            .reduce((a, l) => a + l.remainingVnd, 0);
          let net = 0;
          for (const p of payments) {
            if (p.voidedAt) continue;
            if (p.fromId === m.id) net += p.amountVnd;
            if (p.toId === m.id) net -= p.amountVnd;
          }
          expect(receive - give).toBe((balances.get(m.id) ?? 0) + net);
        }
      }),
      { numRuns: 5_000 },
    );
  });

  it("P-T2 khi mọi lần chuyển ≤ dòng kế hoạch gốc, kế hoạch không đổi", () => {
    fc.assert(
      fc.property(
        scenario,
        fc.array(fc.tuple(fc.nat(), fc.double({ min: 0, max: 1, noNaN: true })), { maxLength: 10 }),
        (s, picks) => {
          const { joinOrder, balances } = build(s);
          const base = planTransfers({ balances, payments: [], joinOrder });
          if (base.length === 0) return;
          const payments: Payment[] = picks.map(([i, frac], k) => {
            const line = base[i % base.length];
            return {
              id: `q${k}`,
              fromId: line.fromId,
              toId: line.toId,
              amountVnd: Math.floor(line.planVnd * frac),
              method: "sent",
              recordedById: line.fromId,
              createdAt: `2026-11-23T11:${String(k).padStart(2, "0")}:00.000Z`,
            };
          });
          // Giữ tổng mỗi cặp ≤ kế hoạch gốc của cặp đó.
          const used = new Map<string, number>();
          const capped = payments.filter((p) => {
            const k = `${p.fromId}>${p.toId}`;
            const limit =
              base.find((l) => l.fromId === p.fromId && l.toId === p.toId)?.planVnd ?? 0;
            const next = (used.get(k) ?? 0) + p.amountVnd;
            if (p.amountVnd <= 0 || next > limit) return false;
            used.set(k, next);
            return true;
          });
          const after = planTransfers({ balances, payments: capped, joinOrder });
          const shape = (lines: TransferLine[]) =>
            lines.filter((l) => l.kind === "pay").map((l) => `${l.fromId}>${l.toId}:${l.planVnd}`);
          expect(shape(after)).toEqual(shape(base));
          expect(after.some((l) => l.kind === "refund")).toBe(false);
        },
      ),
      { numRuns: 5_000 },
    );
  });

  it("P-T3 không dòng âm, không cặp trùng, tất định với thứ tự đầu vào", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const { joinOrder, balances, payments } = build(s);
        const a = planTransfers({ balances, payments, joinOrder });
        const reversed = planTransfers({
          balances: new Map([...balances].reverse()),
          payments: [...payments].reverse(),
          joinOrder: new Map([...joinOrder].reverse()),
        });
        expect(reversed).toEqual(a);
        const seen = new Set<string>();
        for (const line of a) {
          expect(line.remainingVnd).toBeGreaterThanOrEqual(0);
          expect(line.paidVnd).toBeGreaterThanOrEqual(0);
          expect(line.fromId).not.toBe(line.toId);
          const k = `${line.kind}:${line.fromId}>${line.toId}`;
          expect(seen.has(k)).toBe(false);
          seen.add(k);
        }
      }),
      { numRuns: 5_000 },
    );
  });
});

// Nhóm nhỏ, số tiền ít mức, nhiều lần trùng giờ: hay gặp cặp chuyển qua chuyển lại vừa đủ (ròng = 0).
const backAndForth = fc.record({
  expenses: fc.array(
    fc.record({
      amount: fc.constantFrom(100_000, 200_000, 300_000),
      payer: fc.nat(2),
      mask: fc.integer({ min: 1, max: 7 }),
    }),
    { maxLength: 2 },
  ),
  payments: fc.array(
    fc.record({
      from: fc.nat(2),
      to: fc.nat(2),
      amount: fc.constantFrom(100_000, 200_000),
      minute: fc.nat(2),
    }),
    { maxLength: 8 },
  ),
});

describe("planTransfers — chuyển qua chuyển lại", () => {
  it("P-T4 mỗi cặp không bao giờ có hai dòng hoàn lại ngược chiều, và không phụ thuộc thứ tự đầu vào", () => {
    fc.assert(
      fc.property(backAndForth, ({ expenses, payments: raw }) => {
        const { joinOrder, balances, payments } = build({
          n: 3,
          expenses,
          payments: raw.map((p) => ({ ...p, voided: false })),
        });
        const minutes = raw.filter((p) => p.from !== p.to).map((p) => p.minute);
        const timed = payments.map((p, i) => ({
          ...p,
          createdAt: `2026-11-23T10:0${minutes[i]}:00.000Z`,
        }));
        const lines = planTransfers({ balances, payments: timed, joinOrder });
        const refunds = lines.filter((l) => l.kind === "refund");
        for (const l of refunds)
          expect(refunds.some((o) => o.fromId === l.toId && o.toId === l.fromId)).toBe(false);
        expect(planTransfers({ balances, payments: [...timed].reverse(), joinOrder })).toEqual(
          lines,
        );
      }),
      { numRuns: 5_000 },
    );
  });
});

void (null as unknown as MemberId);

describe("planTransfers — hòa thời điểm và lịch sử", () => {
  const T = "2026-11-23T10:00:00.000Z";
  it("nhiều cặp đã trả cùng thời điểm → giữ cặp theo thứ tự vào kèo, kế hoạch không đổi", () => {
    const lines = plan([
      pay("nam", "hung", 870_000, { createdAt: T }),
      pay("tuan", "linh", 80_000, { createdAt: T }),
      pay("tuan", "hung", 190_000, { createdAt: T }),
    ]);
    expect(brief(lines).map((s) => s.replace(/ còn \d+$/, ""))).toEqual(
      SAMPLE_PLAN.map((s) => s.replace(/ còn \d+$/, "")),
    );
  });
  it("hai lần chuyển cùng chiều cùng thời điểm → lastPayment theo id lớn hơn; hai lần bị báo chưa nhận → lần mới nhất", () => {
    const a = pay("khoa", "hung", 400_000, { id: "a1", createdAt: T });
    const b = pay("khoa", "hung", 470_000, { id: "b2", createdAt: T });
    expect(plan([a, b]).find((l) => l.fromId === "khoa")?.lastPayment?.id).toBe("b2");
    const disputed = (p: Payment, at: string): Payment => ({
      ...p,
      voidedAt: at,
      voidReason: "disputed",
      voidedById: "hung",
    });
    const line = plan([
      disputed(a, "2026-11-23T11:00:00.000Z"),
      disputed(b, "2026-11-23T12:00:00.000Z"),
    ]).find((l) => l.fromId === "khoa");
    expect(line?.lastDispute).toMatchObject({ at: "2026-11-23T12:00:00.000Z", amountVnd: 470_000 });
  });
  it("lần chuyển mới hơn lần bị báo → không còn lastDispute; cũ hơn → vẫn còn", () => {
    const old = pay("khoa", "hung", 100_000, { createdAt: "2026-11-23T09:00:00.000Z" });
    const disputed: Payment = {
      ...pay("khoa", "hung", 870_000, { createdAt: "2026-11-23T10:00:00.000Z" }),
      voidedAt: "2026-11-23T11:00:00.000Z",
      voidReason: "disputed",
    };
    expect(plan([old, disputed]).find((l) => l.fromId === "khoa")?.lastDispute).toBeDefined();
  });
});

describe("planTransfers — người được nợ bằng nhau", () => {
  it("hai người được nợ cùng số → người vào kèo trước nhận trước", () => {
    const balances = new Map([
      ["hung", 500_000],
      ["linh", 500_000],
      ["mai", -600_000],
      ["nam", -400_000],
    ]);
    const lines = planTransfers({ balances, payments: [], joinOrder: JOIN_ORDER });
    expect(brief(lines)).toEqual([
      "pay mai→hung 500000 còn 500000",
      "pay mai→linh 100000 còn 100000",
      "pay nam→linh 400000 còn 400000",
    ]);
  });
});
