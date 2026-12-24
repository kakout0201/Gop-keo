import { describe, expect, it } from "vitest";
import { summarizeRanges } from "@/components/Calendar";
import { tapDay, titleFromPlaces } from "@/lib/domain/trip-options";

// Chạm lần lượt các ngày trên lịch, trả về các lựa chọn dạng "14–19".
function tap(mode: "trip" | "day" | "one", ...days: string[]) {
  let state: ReturnType<typeof tapDay> = { ranges: [], anchor: null };
  for (const day of days) state = tapDay(state, day, mode);
  return {
    ...state,
    ranges: state.ranges.map((r) => (r.start === r.end ? r.start : `${r.start}..${r.end}`)),
  };
}
const d = (n: number) => `2027-01-${String(n).padStart(2, "0")}`;

describe("tapDay — chạm lịch ra lựa chọn ngày (R2, AC-01.10)", () => {
  it("đi nhiều ngày: hai lần chạm là một dải, chạm ngược thứ tự cũng được, qua tháng vẫn một dải", () => {
    expect(tap("trip", d(14), d(19)).ranges).toEqual([`${d(14)}..${d(19)}`]);
    expect(tap("trip", d(19), d(14)).ranges).toEqual([`${d(14)}..${d(19)}`]);
    expect(tap("trip", d(31), "2027-02-01").ranges).toEqual([`${d(31)}..2027-02-01`]);
    expect(tap("trip", d(21), d(22), d(14), d(15)).ranges).toEqual([
      `${d(14)}..${d(15)}`,
      `${d(21)}..${d(22)}`,
    ]);
  });
  it("đi trong ngày: T7 và CN liền nhau vẫn là hai lựa chọn; chạm lại thì bỏ", () => {
    expect(tap("day", d(17), d(16)).ranges).toEqual([d(16), d(17)]);
    expect(tap("day", d(16), d(17), d(16)).ranges).toEqual([d(17)]);
  });
  it("chạm lại ngày đi, hoặc chạm vào giữa một dải: bỏ lựa chọn đó", () => {
    expect(tap("trip", d(14), d(14))).toMatchObject({ ranges: [], anchor: null });
    expect(tap("trip", d(14), d(19), d(16))).toMatchObject({ ranges: [], anchor: null });
  });
  it("dải mới trùm lên lựa chọn cũ thì thay lựa chọn cũ, không bao giờ chồng nhau", () => {
    expect(tap("trip", d(15), d(16), d(12), d(20)).ranges).toEqual([`${d(12)}..${d(20)}`]);
    expect(tap("trip", d(15), d(18), d(12), d(16)).ranges).toEqual([`${d(12)}..${d(16)}`]);
  });
  it("tối đa 14 ngày: đúng 14 thì được, ngày thứ 15 là lựa chọn khác", () => {
    expect(tap("trip", d(1), d(14)).ranges).toEqual([`${d(1)}..${d(14)}`]);
    expect(tap("trip", d(1), d(15))).toMatchObject({
      ranges: [d(1), d(15)],
      anchor: d(15),
      tooLong: true,
    });
    // Quá xa mà chạm trúng lựa chọn cũ: không được xóa nó.
    expect(tap("trip", d(20), d(21), d(1), d(20)).ranges).toEqual([d(1), `${d(20)}..${d(21)}`]);
  });
  it("đã chốt ngày: luôn chỉ một khoảng, chạm tiếp là chọn lại", () => {
    expect(tap("one", d(14), d(16)).ranges).toEqual([`${d(14)}..${d(16)}`]);
    expect(tap("one", d(14), d(16), d(15))).toMatchObject({ ranges: [d(15)], anchor: d(15) });
    expect(tap("one", d(1), d(20))).toMatchObject({ ranges: [d(20)], tooLong: true });
  });
});

describe("titleFromPlaces — để trống 'Tên chung của kèo' (AC-33.6)", () => {
  it("ghép tên các nơi; quá 60 ký tự thì rút gọn", () => {
    expect(titleFromPlaces([])).toBe("");
    expect(titleFromPlaces(["Đà Lạt"])).toBe("Đà Lạt");
    expect(titleFromPlaces(["Vũng Tàu", "Đà Lạt"])).toBe("Vũng Tàu hay Đà Lạt");
    expect(titleFromPlaces(["Vũng Tàu", "Đà Lạt", "Đà Nẵng"])).toBe("Vũng Tàu, Đà Lạt hay Đà Nẵng");
    const long = titleFromPlaces(Array.from({ length: 6 }, () => "a".repeat(40)));
    expect(long).toBe(`${"a".repeat(40)} hay 5 nơi khác`);
    expect(long.length).toBeLessThanOrEqual(60);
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
