import { describe, expect, it } from "vitest";
import { memoryData, memoryLayout, summaryData, summaryLayout } from "@/lib/view/summary-image";
import type { TripView } from "@/lib/view/types";

// Slice 09 (PRD R14, AC-27.x): dữ liệu và bố cục ảnh tổng kết. Không số TK, không link/slug.
const NBSP = new RegExp(" ", "g");
const norm = (s: string) => s.replace(NBSP, " ");

const SLUG = "AbCdEfGhIjKlMnOp";
function view(over: Partial<TripView> = {}): TripView {
  const members = ["Hùng", "Tuấn", "Mai"].map((name, i) => ({ id: `m${i + 1}`, name }));
  return {
    trip: {
      slug: SLUG,
      title: "Vũng Tàu 2N1Đ",
      status: "closed",
      closed: { dateOptionId: "d1", placeOptionId: "p1", closedAt: "2026-12-01T00:00:00Z" },
    },
    members,
    dateOptions: [{ id: "d1", label: "T7–CN 14–15/12" }],
    placeOptions: [{ id: "p1", name: "Homestay Biển Xanh", pricePerNightVnd: null }],
    expenses: [
      { payerId: "m1", amountVnd: 600_000 },
      { payerId: "m1", amountVnd: 300_000 },
    ],
    totals: { expenseCount: 2, expenseSumVnd: 900_000 },
    balances: [
      { memberId: "m1", balanceVnd: 600_000 },
      { memberId: "m2", balanceVnd: -300_000 },
      { memberId: "m3", balanceVnd: -300_000 },
    ],
    progress: { doneLines: 1, totalLines: 2, paidVnd: 300_000, totalVnd: 600_000 },
    accounts: { m1: { accountNumber: "000011112222", accountName: "NGUYEN VAN HUNG" } },
    ...over,
  } as unknown as TripView;
}

describe("summaryData", () => {
  it("AC-27.2 tên kèo, ngày/chỗ đã chốt, tổng chi, từng người đã chi và nhận/trả, tiến độ", () => {
    const d = summaryData(view());
    expect(d.title).toBe("Vũng Tàu 2N1Đ");
    expect(d.when).toBe("Đã chốt: T7–CN 14–15/12 · Homestay Biển Xanh");
    expect(norm(d.total)).toBe("Tổng chi: 900.000 ₫ · 2 khoản");
    expect(d.rows.map((r) => [r.name, norm(r.paid), norm(r.result), r.tone])).toEqual([
      ["Hùng", "Đã chi 900.000 ₫", "Nhận 600.000 ₫", "receive"],
      ["Tuấn", "Đã chi 0 ₫", "Trả 300.000 ₫", "pay"],
      ["Mai", "Đã chi 0 ₫", "Trả 300.000 ₫", "pay"],
    ]);
    expect(d.progress).toBe("Đã trả 1/2 lần chuyển");
  });

  it("AC-27.3 không có số tài khoản, tên chủ TK, link hay slug", () => {
    const text = JSON.stringify(summaryData(view()));
    expect(text).not.toContain("000011112222");
    expect(text).not.toContain("NGUYEN VAN HUNG");
    expect(text).not.toContain(SLUG);
    expect(text).not.toMatch(/https?:|\/k\//);
  });

  it("kèo chưa chốt, không ai nợ ai, chốt không có chỗ", () => {
    const d = summaryData(
      view({
        trip: { slug: SLUG, title: "Đà Lạt", status: "voting" } as TripView["trip"],
        balances: [{ memberId: "m1", balanceVnd: 0 }],
        progress: { doneLines: 0, totalLines: 0, paidVnd: 0, totalVnd: 0 },
      }),
    );
    expect(d.when).toBeNull();
    expect(d.progress).toBe("Không ai phải chuyển cho ai");
    expect(d.rows.map((r) => r.result)).toEqual([
      "Không cần trả",
      "Không cần trả",
      "Không cần trả",
    ]);
    const noPlace = summaryData(view({ placeOptions: [] as unknown as TripView["placeOptions"] }));
    expect(noPlace.when).toBe("Đã chốt: T7–CN 14–15/12");
  });
});

describe("summaryLayout", () => {
  it("cao theo số người, mọi dòng nằm trong ảnh và theo thứ tự", () => {
    const d = summaryData(view());
    const l3 = summaryLayout(d);
    const l13 = summaryLayout({ ...d, rows: Array(13).fill(d.rows[0]) });
    expect(l3.height).toBe(960); // nhóm nhỏ: tối thiểu 3:4, vẫn là ảnh dọc
    expect(l13.height).toBe(l13.madeAtY + 40);
    expect(l3.madeAtY).toBe(920); // đáy ảnh
    expect(l13.progressY - l3.progressY).toBe(10 * l3.rowH);
    const ys = [
      l3.titleY,
      l3.whenY!,
      l3.totalY,
      l3.averageY,
      l3.rowsTop,
      l3.progressY,
      l3.madeAtY,
      l3.height,
    ];
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(summaryLayout({ ...d, when: null }).whenY).toBeNull();
  });
});

const labelled = (rows: [number, string | null][], over: Partial<TripView> = {}) =>
  view({
    expenses: rows.map(([amountVnd, category]) => ({
      payerId: "m1",
      amountVnd,
      category,
    })) as unknown as TripView["expenses"],
    totals: { expenseCount: rows.length, expenseSumVnd: rows.reduce((s, [a]) => s + a, 0) },
    ...over,
  });

describe("trung bình và tỷ lệ phân loại (AC-27.5)", () => {
  it("trung bình làm tròn tới đồng, có dấu ~", () => {
    const d = summaryData(labelled([[1_000_000, null]]));
    expect(norm(d.average)).toBe("Trung bình ~333.333 ₫/người");
  });

  it("thứ tự cố định, khoản chưa phân loại gộp vào Khác, phần rất nhỏ ghi <1%", () => {
    const d = summaryData(
      labelled([
        [300_000, "fun"],
        [500_000, "food"],
        [199_000, null],
        [1_000, "stay"],
      ]),
    );
    expect(d.categories.map((c) => [c.label, norm(c.amount), c.percent])).toEqual([
      ["Ăn uống", "500.000 ₫", "50%"],
      ["Chỗ ở", "1.000 ₫", "<1%"],
      ["Vui chơi", "300.000 ₫", "30%"],
      ["Khác", "199.000 ₫", "20%"],
    ]);
    expect(d.categories.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
    const l = summaryLayout(d);
    expect(l.barY).toBeGreaterThan(l.averageY);
    expect(l.legendY).toBeGreaterThan(l.barY!);
    expect(l.rowsTop).toBeGreaterThan(l.legendY + l.legendRowH); // chú thích 2 hàng
  });

  it("chưa khoản nào có phân loại → không có tỷ lệ", () => {
    const d = summaryData(labelled([[600_000, null]]));
    expect(d.categories).toEqual([]);
    expect(summaryLayout(d).barY).toBeNull();
  });
});

describe("memoryData (AC-27.6, AC-27.7)", () => {
  const d = memoryData(
    labelled([
      [600_000, "food"],
      [300_000, "stay"],
    ]),
  );

  it("có tên kèo, ngày và chỗ, số bạn, tổng chi, trung bình, phân loại", () => {
    expect(d.title).toBe("Vũng Tàu 2N1Đ");
    expect(d.when).toBe("T7–CN 14–15/12 · Homestay Biển Xanh");
    expect(d.people).toBe("3 người bạn");
    expect(norm(d.total)).toBe("900.000 ₫");
    expect(norm(d.average)).toBe("Trung bình ~300.000 ₫/người");
    expect(d.count).toBe("2 khoản chi");
    expect(d.categories.map((c) => c.percent)).toEqual(["67%", "33%"]);
  });

  it("không có tên thành viên, ai nợ ai, tiến độ trả, số TK, link hay slug", () => {
    expect(Object.keys(d).sort()).toEqual(
      ["average", "categories", "count", "people", "title", "total", "when"], // thêm trường mới phải xem lại quyền riêng tư
    );
    const text = JSON.stringify(d);
    for (const secret of ["Hùng", "Tuấn", "Mai", "000011112222", "NGUYEN VAN HUNG", SLUG])
      expect(text).not.toContain(secret);
    expect(text).not.toMatch(/Nhận|Trả|Đã chi|nợ|https?:|\/k\//i);
  });

  it("che số tiền, số TK người dùng tự gõ vào tên kèo hay tên chỗ", () => {
    const v = labelled([[600_000, null]]);
    v.trip.title = "Đà Lạt 0000-1111-2222 zalo.me/g/abc";
    v.placeOptions = [
      { id: "p1", name: "Villa 870k", pricePerNightVnd: null },
    ] as unknown as TripView["placeOptions"];
    const masked = JSON.stringify(memoryData(v));
    expect(masked).not.toMatch(/0000|zalo|870k/);
  });

  it("bố cục: đúng thứ tự, tối thiểu 3:4, đủ chỗ cho 5 phân loại và tên 2 dòng", () => {
    const five = { ...d, categories: Array(5).fill(d.categories[0]) };
    const l = memoryLayout(five, 2);
    const ys = [l.labelY, l.titleY, l.whenY!, l.peopleY, l.bandH, l.totalLabelY, l.totalY];
    ys.push(l.averageY, l.chartY, l.chartY + 4 * l.chartRowH + 30, l.footerY, l.height);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(memoryLayout({ ...d, when: null, categories: [] }, 1).height).toBe(960);
  });
});

it("nơi đi đã chốt có trong cả hai ảnh; ảnh Kỷ niệm che số tiền gõ vào tên nơi", () => {
  const v = view({
    dateOptions: [
      { id: "d1", destination: "Đà Lạt 870k", label: "T7–CN 14–15/12" },
    ] as unknown as TripView["dateOptions"],
  });
  expect(summaryData(v).when).toBe("Đã chốt: Đà Lạt 870k · T7–CN 14–15/12 · Homestay Biển Xanh");
  expect(memoryData(v).when).toBe("Đà Lạt … · T7–CN 14–15/12 · Homestay Biển Xanh");
});
