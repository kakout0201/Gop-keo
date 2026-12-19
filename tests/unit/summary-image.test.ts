import { describe, expect, it } from "vitest";
import { summaryData, summaryLayout } from "@/lib/view/summary-image";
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
  it("AC-27.2 tên kèo, ngày/chỗ đã chốt, tổng chi, từng người đã chi và nhận/trả, tiến độ, giờ lập", () => {
    const d = summaryData(view(), "2026-12-19T14:12:00Z");
    expect(d.title).toBe("Vũng Tàu 2N1Đ");
    expect(d.when).toBe("Đã chốt: T7–CN 14–15/12 · Homestay Biển Xanh");
    expect(norm(d.total)).toBe("Tổng chi: 900.000 ₫ · 2 khoản");
    expect(d.rows.map((r) => [r.name, norm(r.paid), norm(r.result), r.tone])).toEqual([
      ["Hùng", "Đã chi 900.000 ₫", "Nhận 600.000 ₫", "receive"],
      ["Tuấn", "Đã chi 0 ₫", "Trả 300.000 ₫", "pay"],
      ["Mai", "Đã chi 0 ₫", "Trả 300.000 ₫", "pay"],
    ]);
    expect(d.progress).toBe("Đã trả 1/2 lần chuyển");
    expect(d.madeAt).toBe("Lập lúc 21:12 19/12 · Góp Kèo");
  });

  it("AC-27.3 không có số tài khoản, tên chủ TK, link hay slug", () => {
    const text = JSON.stringify(summaryData(view(), "2026-12-19T14:12:00Z"));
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
      "2026-12-19T14:12:00Z",
    );
    expect(d.when).toBeNull();
    expect(d.progress).toBe("Không ai phải chuyển cho ai");
    expect(d.rows.map((r) => r.result)).toEqual(["Không nợ ai", "Không nợ ai", "Không nợ ai"]);
    const noPlace = summaryData(
      view({ placeOptions: [] as unknown as TripView["placeOptions"] }),
      "2026-12-19T14:12:00Z",
    );
    expect(noPlace.when).toBe("Đã chốt: T7–CN 14–15/12");
  });
});

describe("summaryLayout", () => {
  it("cao theo số người, mọi dòng nằm trong ảnh và theo thứ tự", () => {
    const d = summaryData(view(), "2026-12-19T14:12:00Z");
    const l3 = summaryLayout(d);
    const l13 = summaryLayout({ ...d, rows: Array(13).fill(d.rows[0]) });
    expect(l3.height).toBe(960); // nhóm nhỏ: tối thiểu 3:4, vẫn là ảnh dọc
    expect(l13.height).toBe(l13.madeAtY + 40);
    expect(l3.madeAtY).toBe(920); // đáy ảnh
    expect(l13.progressY - l3.progressY).toBe(10 * l3.rowH);
    const ys = [l3.titleY, l3.whenY!, l3.totalY, l3.rowsTop, l3.progressY, l3.madeAtY, l3.height];
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(summaryLayout({ ...d, when: null }).whenY).toBeNull();
  });
});
