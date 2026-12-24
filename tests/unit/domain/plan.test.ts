import { describe, expect, it } from "vitest";
import { planDays, planText, tripCountdown, type PlanItem } from "@/lib/domain/plan";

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
