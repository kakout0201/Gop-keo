import { describe, expect, it } from "vitest";
import { summarizeRanges, toRanges } from "@/components/Calendar";

describe("toRanges — ngày đã chọn → khoảng liên tiếp (PRD R2)", () => {
  it("gộp ngày liền nhau, tách ngày rời", () => {
    expect(
      toRanges(["2026-11-15", "2026-11-14", "2026-11-21", "2026-11-22", "2026-11-28"]),
    ).toEqual([
      { start: "2026-11-14", end: "2026-11-15" },
      { start: "2026-11-21", end: "2026-11-22" },
      { start: "2026-11-28", end: "2026-11-28" },
    ]);
  });
  it("qua tháng vẫn là một khoảng (G12)", () => {
    expect(toRanges(["2026-11-30", "2026-12-01"])).toEqual([
      { start: "2026-11-30", end: "2026-12-01" },
    ]);
  });
  it("dài quá 14 ngày → tách khoảng mới", () => {
    const days = Array.from({ length: 16 }, (_, i) =>
      new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10),
    );
    expect(toRanges(days)).toEqual([
      { start: "2026-11-01", end: "2026-11-14" },
      { start: "2026-11-15", end: "2026-11-16" },
    ]);
  });
  it("không chọn gì → rỗng", () => {
    expect(toRanges([])).toEqual([]);
  });
});

describe("summarizeRanges — dòng 'Đã chọn' ở S1", () => {
  it("cùng tháng: 14–15, 21–22, 28–29/11", () => {
    expect(
      summarizeRanges([
        { start: "2026-11-14", end: "2026-11-15" },
        { start: "2026-11-21", end: "2026-11-22" },
        { start: "2026-11-28", end: "2026-11-29" },
      ]),
    ).toBe("14–15, 21–22, 28–29/11");
  });
  it("hai tháng và khoảng qua tháng", () => {
    expect(
      summarizeRanges([
        { start: "2026-11-28", end: "2026-11-28" },
        { start: "2026-11-30", end: "2026-12-01" },
        { start: "2026-12-05", end: "2026-12-06" },
      ]),
    ).toBe("28/11, 30/11–1/12, 5–6/12");
  });
});
