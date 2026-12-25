import { describe, expect, it } from "vitest";
import {
  firstLink,
  parsePlanLines,
  planDays,
  planText,
  tripCountdown,
  type PlanItem,
} from "@/lib/domain/plan";

const item = (over: Partial<PlanItem>): PlanItem => ({
  id: "x",
  dayNo: 1,
  time: null,
  title: "Việc",
  note: null,
  url: null,
  assigneeId: null,
  done: false,
  version: 1,
  ...over,
});
const trip = { start: "2026-11-30", end: "2026-12-02" };

describe("planDays (R18)", () => {
  it("đã chốt: chuẩn bị + đủ số ngày, có ngày tháng qua tháng mới, đánh dấu hôm nay", () => {
    const days = planDays([], trip, [], "2026-12-01");
    expect(days.map((d) => d.label)).toEqual([
      "Chuẩn bị",
      "Ngày 1 · T2 30/11",
      "Ngày 2 · T3 1/12",
      "Ngày 3 · T4 2/12",
    ]);
    expect(days.map((d) => d.isToday)).toEqual([false, false, true, false]);
  });

  it("đang vote: đủ cho lựa chọn dài nhất, chưa có ngày tháng; chưa có lựa chọn nào vẫn có 1 ngày", () => {
    const options = [{ start: "2026-11-14", end: "2026-11-14" }, trip];
    const labels = planDays([], null, options, "2026-12-01").map((d) => d.label);
    expect(labels).toEqual(["Chuẩn bị", "Ngày 1", "Ngày 2", "Ngày 3"]);
    expect(planDays([], null, [], "2026-12-01")).toHaveLength(2);
  });

  it("chốt ngắn hơn lúc lên lịch: mục ở ngày thừa vẫn hiện", () => {
    const days = planDays([item({ dayNo: 5 })], trip, [], "2026-11-01");
    expect(days).toHaveLength(6);
    expect(days[5]).toMatchObject({ label: "Ngày 5 · ngoài ngày đã chốt", isToday: false });
    expect(days[5].items).toHaveLength(1);
  });

  it("xếp theo giờ, chưa có giờ nằm cuối theo thứ tự thêm", () => {
    const items = [
      item({ title: "b" }),
      item({ title: "tối", time: "19:00" }),
      item({ title: "a" }),
      item({ title: "sáng", time: "07:30" }),
    ];
    const day = planDays(items, trip, [], "2026-11-01")[1];
    expect(day.items.map((i) => i.title)).toEqual(["sáng", "tối", "b", "a"]);
  });
});

describe("tripCountdown", () => {
  it.each([
    ["2026-11-25", "Còn 5 ngày"],
    ["2026-11-29", "Ngày mai đi"],
    ["2026-11-30", "Ngày 1/3"],
    ["2026-12-02", "Ngày 3/3"],
    ["2026-12-03", null],
  ])("%s → %s", (today, text) => expect(tripCountdown(trip, today)).toBe(text));
  it("chuyến một ngày", () =>
    expect(tripCountdown({ start: "2026-11-30", end: "2026-11-30" }, "2026-11-30")).toBe(
      "Hôm nay",
    ));
});

describe("planText", () => {
  it("bỏ ngày trống, có giờ, người lo và dấu đã xong", () => {
    const items = [
      item({ dayNo: 0, title: "Mang loa", assigneeId: "nam", done: true }),
      item({ dayNo: 2, title: "Săn mây", time: "05:00" }),
      item({ dayNo: 2, title: "Ăn tối" }),
    ];
    const days = planDays(items, trip, [], "2026-11-01");
    expect(planText("Đà Lạt", days, () => "Nam", "https://x.vn/k/a/lich-trinh")).toBe(
      [
        "Lịch trình Đà Lạt",
        "",
        "Chuẩn bị",
        "✓ Mang loa (Nam lo)",
        "",
        "Ngày 2 · T3 1/12",
        "- 05:00 Săn mây",
        "- Ăn tối",
        "",
        "Xem và sửa: https://x.vn/k/a/lich-trinh",
      ].join("\n"),
    );
  });
});

describe("parsePlanLines (US-35)", () => {
  const one = (line: string) => {
    const [item] = parsePlanLines(line, true);
    return [item.time, item.title];
  };
  it.each([
    ["7:30 Ăn sáng", "07:30", "Ăn sáng"],
    ["07:30 - Ăn sáng", "07:30", "Ăn sáng"],
    ["7h Ăn sáng", "07:00", "Ăn sáng"],
    ["7H30: Ăn sáng", "07:30", "Ăn sáng"],
    ["7g30 Ăn sáng", "07:30", "Ăn sáng"],
    ["7 giờ Ăn sáng", "07:00", "Ăn sáng"],
    ["7 giờ 30 phút, Ăn sáng", "07:30", "Ăn sáng"],
    ["- 9h sáng đi tắm biển", "09:00", "đi tắm biển"],
    ["2h chiều tập trung", "14:00", "tập trung"],
    ["6 giờ tối ăn lẩu", "18:00", "ăn lẩu"],
    ["12h trưa về", "12:00", "về"],
    ["1h trưa ngủ", "13:00", "ngủ"],
    ["10h đêm nhậu", "22:00", "nhậu"],
    ["12h đêm đón giao thừa", "00:00", "đón giao thừa"],
    ["1h đêm lên xe", "01:00", "lên xe"],
    ["0:15 Lên xe", "00:15", "Lên xe"],
    ["1. 8h Ăn phở", "08:00", "Ăn phở"],
    ["7h rưỡi ăn sáng", "07:30", "ăn sáng"],
    ["7h30 phút ăn sáng", "07:30", "ăn sáng"],
    ["7h30' Ăn sáng", "07:30", "Ăn sáng"],
    ["7h pha cà phê", "07:00", "pha cà phê"],
    ["12h tối ngủ", "00:00", "ngủ"],
    ["⏰ 7h Ăn sáng", "07:00", "Ăn sáng"],
    ["7h30\tĂn sáng\tNhà Chung", "07:30", "Ăn sáng Nhà Chung"],
    ["2h chiều tắm biển".normalize("NFD"), "14:00", "tắm biển"],
    ["7h30-9 Tham quan", "07:30", "7h30-9 Tham quan"],
    ["7h → 9h ăn", "07:00", "7h → 9h ăn"],
    ["7h~9h ăn", "07:00", "7h~9h ăn"],
    ["7.30 Cà phê", "07:30", "Cà phê"],
    ["7.30 Củ Chi", "07:30", "Củ Chi"],
    ["2.30 chiều Đồng Nai", "14:30", "Đồng Nai"],
    ["7.10 Ăn sáng", "07:10", "Ăn sáng"],
    ["2.15 chiều đi chợ", "14:15", "đi chợ"],
    ["7.30 - 9.00 Tham quan", "07:30", "7.30 - 9.00 Tham quan"],
    // Có giờ kết thúc: giữ cả dòng để không mất chữ.
    ["7h - 9h Tham quan", "07:00", "7h - 9h Tham quan"],
    ["14:00-15:30 Nghỉ", "14:00", "14:00-15:30 Nghỉ"],
  ])("%s", (line, time, title) => expect(one(line)).toEqual([time, title]));

  it.each([
    "Chụp hình ở hải đăng",
    "2 người đi chợ",
    "10g cà phê",
    "7 hộp sữa",
    "25h Ăn",
    "7:75 Ăn",
    "3 giờ30x",
    "Ăn lúc 7h",
    "8h kém 15 xuất phát",
    "7:30 PM ăn tối",
    "7h 30 người tập trung",
    "🏖️ Tắm biển",
    "7h",
    "500.000 tiền cọc",
    "7.300 tiền xe",
    "1.5tr đặt cọc",
    "2.50 triệu cọc",
    "1.50 kg thịt",
    "10.50% giảm giá",
    "24.12 Noel",
    "20.10 Tặng hoa mẹ",
    "15.10 - 17.10 Đà Lạt",
    "2.50 tỉ cọc",
    "1.50 ký thịt",
    "12.50$ vé",
    "7.99 Ăn",
    "15.10.2026 họp",
    "7.5 Ăn",
    "7.30 PM ăn tối",
  ])("không chắc là giờ đầu dòng thì để nguyên: %s", (line) =>
    expect(one(line)).toEqual([null, line]),
  );

  it("rõ ràng là giờ mà số sai thì đánh dấu để báo; chữ thường thì không", () => {
    const bad = (line: string) => parsePlanLines(line, true)[0].badTime;
    for (const line of ["25h Ăn khuya", "7h99 Ăn sáng", "7:75 Ăn", "25h5 Ăn"])
      expect(bad(line)).toBe("Giờ chưa đúng nên sẽ lưu không có giờ");
    expect(bad("7h5 Ăn")).toBe("Giờ chưa rõ (gõ 7h05 hoặc 7h50), nên sẽ lưu không có giờ");
    expect(bad("7:5 Ăn")).toBe("Giờ chưa rõ (gõ 7:05 hoặc 7:50), nên sẽ lưu không có giờ");
    expect(bad("7h0 Ăn")).toBe("Giờ chưa rõ (gõ 7h00), nên sẽ lưu không có giờ");
    expect(bad("7h8 Ăn")).toBe("Giờ chưa rõ (gõ 7h08), nên sẽ lưu không có giờ"); // 7h80 không có thật
    for (const line of ["7h Ăn", "10g cà phê", "8h kém 15 xuất phát", "Ăn lúc 25h", "24.12 Noel"])
      expect(bad(line)).toBeUndefined();
    expect(parsePlanLines("25h Gọi xe", false)[0].badTime).toBeUndefined();
  });

  it("mỗi dòng một việc, bỏ dòng trống và dấu đầu dòng; việc chuẩn bị không tách giờ", () => {
    expect(
      parsePlanLines(" • Đặt phòng \r\n\n  \n---\n\u200b\n* Thuê xe\n✓ Mang loa", false),
    ).toEqual([
      { time: null, title: "Đặt phòng" },
      { time: null, title: "Thuê xe" },
      { time: null, title: "Mang loa" },
    ]);
    expect(parsePlanLines("7h Gọi xe", false)).toEqual([{ time: null, title: "7h Gọi xe" }]);
    expect(parsePlanLines(" \n ", true)).toEqual([]);
  });
});

it.each([
  ["Xem nè! https://vt.tiktok.com/abc/ #vungtau", "https://vt.tiktok.com/abc/"],
  ["Link: https://a.vn/x, hay lắm", "https://a.vn/x"],
  ["(https://a.vn/x)", "https://a.vn/x"],
  ["https://vi.wikipedia.org/wiki/Hue_(TP)", "https://vi.wikipedia.org/wiki/Hue_(TP)"],
  ["Https://a.vn/X", "https://a.vn/X"],
  ["a.vn", "a.vn"],
  ["", ""],
])("firstLink (US-34): %s", (text, link) => expect(firstLink(text)).toBe(link));
