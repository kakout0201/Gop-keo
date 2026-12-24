import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ExpenseTitle } from "@/lib/schemas";
import { CreateTripInput } from "@/lib/trip-input";

// Câu lỗi hiện thẳng dưới ô nhập ở /tao: phải là tiếng Việt, không phải câu mặc định của Zod.
const errors = (input: unknown) => {
  const r = CreateTripInput.safeParse(input);
  return r.success ? {} : z.flattenError(r.error).fieldErrors;
};
const range = (i: number) => {
  const day = `2099-01-${String(i * 2 + 1).padStart(2, "0")}`;
  return { start: day, end: day };
};
const place = { name: "Biển", pricePerNightVnd: null, url: null };

describe("câu lỗi ở màn Tạo kèo", () => {
  it("để trống", () => {
    expect(errors({ title: " ", creatorName: "", dateRanges: [], places: [] })).toEqual({
      title: ["Tên chuyến đi không được để trống"],
      creatorName: expect.arrayContaining(["Tên của bạn không được để trống"]),
      dateRanges: ["Chọn ít nhất 1 ngày"],
    });
    expect(ExpenseTitle.safeParse("").error!.issues[0].message).toBe(
      "Tên khoản chi không được để trống",
    );
  });

  it("quá dài, quá nhiều, link và giá sai: không còn câu tiếng Anh nào", () => {
    const found = errors({
      title: "a".repeat(61),
      creatorName: "a".repeat(31),
      dateRanges: Array.from({ length: 11 }, (_, i) => range(i)),
      places: [
        ...Array.from({ length: 5 }, () => place),
        { ...place, name: "", url: "abc" },
        { name: "a".repeat(81), pricePerNightVnd: 2_000_000_000, url: "http://x.vn" },
      ],
    });
    expect(Object.keys(found).sort()).toEqual(["creatorName", "dateRanges", "places", "title"]);
    const huge = (v: number) =>
      errors({
        title: "a",
        creatorName: "a",
        dateRanges: [range(1)],
        places: [{ ...place, pricePerNightVnd: v }],
      });
    for (const v of [1e17, Infinity, 1.5]) expect(huge(v).places?.[0]).toBe("Số tiền không hợp lệ");
    for (const v of [0, 999]) expect(huge(v).places?.[0]).toBe("Giá chỗ ở tối thiểu 1.000 ₫");
    expect(huge(1000).places).toBeUndefined();
    for (const m of Object.values(found).flat()) expect(m).not.toMatch(/expected|invalid|must/i);
  });

  it("nhiều nơi đi: trùng ngày được giữa hai nơi; trùng tên + ngày, hoặc sót tên thì báo", () => {
    const dates = (...ranges: object[]) =>
      errors({ title: "a", creatorName: "a", dateRanges: ranges, places: [] }).dateRanges;
    const at = (destination: string | null, i = 1) => ({ ...range(i), destination });
    expect(dates(at("Đà Lạt"), at("Vũng Tàu"))).toBeUndefined();
    expect(dates(at("Đà Lạt"), at("Đà Lạt", 3))).toBeUndefined();
    expect(dates(at("Đà Lạt"), at("ĐÀ LẠT "))).toEqual([
      expect.stringContaining("bị ghi hai lần với ngày trùng nhau"),
    ]);
    expect(dates(at("Đà Lạt"), range(5))).toEqual(["Ghi tên cho từng nơi đi nhé"]);
    expect(dates(at(" "))).toEqual(["Tên nơi đi không được để trống"]);
    expect(dates(at("a".repeat(41)))).toEqual(["Tên nơi đi tối đa 40 ký tự"]);
    expect(dates(range(1), range(1))).toEqual(["Các khoảng ngày bị chồng nhau"]);
  });

  it("chỗ ở phải thuộc một nơi đang có; tối đa 6 chỗ mỗi nơi, 10 chỗ cả kèo (v1.5)", () => {
    const at = (destination: string | null, i = 1) => ({ ...range(i), destination });
    const places = (dateRanges: object[], where: (string | null)[]) =>
      errors({
        title: "a",
        creatorName: "a",
        dateRanges,
        places: where.map((destination) => ({ ...place, destination })),
      }).places;
    const two = [at("Đà Lạt"), at("Vũng Tàu")];
    const each = (a: number, b: number) => [
      ...Array.from({ length: a }, () => "Đà Lạt"),
      ...Array.from({ length: b }, () => "Vũng Tàu"),
    ];
    expect(places(two, each(6, 4))).toBeUndefined();
    expect(places(two, each(7, 0))).toEqual(["Đà Lạt: tối đa 6 chỗ ở"]);
    expect(places(two, each(6, 5))).toEqual(["Tối đa 10 chỗ ở"]);
    for (const bad of [[null], ["Đà Nẵng"]])
      expect(places(two, bad)).toEqual(["Có chỗ ở chưa rõ thuộc nơi đi nào"]);
    expect(places([range(1)], ["Đà Lạt"])).toEqual(["Có chỗ ở chưa rõ thuộc nơi đi nào"]);
    expect(places([range(1)], Array(7).fill(null))).toEqual(["Tối đa 6 chỗ ở"]);
  });

  it("đã chốt ngày: đúng 1 khoảng, tối đa 1 chỗ ở; tên chép không trùng người tạo (US-36, R13)", () => {
    const make = (over: object) =>
      errors({ title: "a", creatorName: "Hùng", dateRanges: [range(1)], places: [], ...over });
    const fixed = (over: object) => make({ closed: true, ...over });
    expect(fixed({ places: [place] })).toEqual({});
    expect(fixed({ dateRanges: [range(1), range(3)] }).dateRanges).toHaveLength(1);
    expect(fixed({ dateRanges: [{ ...range(1), destination: "Đà Lạt" }] }).dateRanges).toHaveLength(
      1,
    );
    expect(fixed({ places: [place, place] }).places).toHaveLength(1);
    expect(make({ members: ["Linh", "Tuấn"] })).toEqual({});
    expect(make({ members: ["hung."] }).creatorName?.[0]).toContain("Nhóm đã có hung.");
    expect(make({ members: ["Linh", "linh"] }).creatorName).toHaveLength(1);
    expect(make({ members: Array.from({ length: 20 }, (_, i) => `N${i}`) }).members).toEqual([
      "Nhóm tối đa 20 người",
    ]);
  });
});
