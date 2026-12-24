import { describe, expect, it } from "vitest";
import { closingNote, defaultClosingChoice, pinnedSummary } from "@/lib/view/sections/closing";
import type { TripView } from "@/lib/view/types";

// S5/S6 (US-06, PRD R2): lựa chọn mặc định khi chốt, câu "Còn … chưa vote", thẻ ghim.
const members = ["Hùng", "Linh", "Tuấn", "Khoa"].map((name, i) => ({
  id: `m${i + 1}`,
  name,
  joinOrder: i + 1,
  initials: name[0],
  colorIndex: i,
  hasVoted: i < 3,
  hasPayoutAccount: false,
  isNew: false,
}));

function view(over: Partial<TripView> = {}): TripView {
  return {
    trip: { slug: "AAAAAAAAAAAAAAAA", title: "Vũng Tàu 2N1Đ", status: "voting", createdAt: "" },
    viewer: { memberId: "m1", isCreator: true, isOriginDevice: true },
    creatorMemberId: "m1",
    members,
    dateOptions: [
      {
        id: "d1",
        start: "2026-11-14",
        end: "2026-11-15",
        label: "T7–CN 14–15/11",
        voterIds: ["m1"],
        leading: false,
      },
      {
        id: "d2",
        start: "2026-11-21",
        end: "2026-11-22",
        label: "T7–CN 21–22/11",
        voterIds: ["m1", "m2"],
        leading: true,
      },
      {
        id: "d3",
        start: "2026-11-28",
        end: "2026-11-29",
        label: "T7–CN 28–29/11",
        voterIds: [],
        leading: false,
      },
    ],
    placeOptions: [
      {
        id: "p1",
        name: "Homestay Biển Xanh",
        pricePerNightVnd: 2_800_000,
        url: "https://example.com/bien-xanh",
        voterIds: ["m1"],
        leading: true,
      },
      {
        id: "p2",
        name: "Villa Bãi Sau",
        pricePerNightVnd: null,
        url: null,
        voterIds: ["m2"],
        leading: true,
      },
    ],
    voteSummary: { votedCount: 3, memberCount: 4, notVotedIds: ["m4"] },
    ...over,
  } as TripView;
}

describe("defaultClosingChoice (R2: nhiều phiếu nhất, hòa thì ngày sớm hơn / chỗ thêm trước)", () => {
  it("chọn ngày nhiều phiếu nhất; chỗ hòa → chỗ thêm trước", () => {
    expect(defaultClosingChoice(view())).toEqual({ dateOptionId: "d2", placeOptionId: "p1" });
  });

  it("ngày hòa → ngày sớm hơn; không ai vote → lựa chọn đầu", () => {
    const v = view();
    v.dateOptions[0].voterIds = ["m1", "m3"];
    expect(defaultClosingChoice(v).dateOptionId).toBe("d1");
    for (const o of v.dateOptions) o.voterIds = [];
    expect(defaultClosingChoice(v).dateOptionId).toBe("d1");
  });

  it("kèo không có chỗ → placeOptionId null", () => {
    expect(defaultClosingChoice(view({ placeOptions: [] })).placeOptionId).toBeNull();
  });
});

describe("closingNote (AC-06.1)", () => {
  it("một người chưa vote", () => {
    expect(closingNote(view())).toBe(
      "Còn Khoa chưa chọn. Chốt luôn cũng được, Khoa vẫn xem được kết quả.",
    );
  });

  it("nhiều người chưa vote → nối bằng dấu phẩy và 'và'", () => {
    const v = view({
      voteSummary: { votedCount: 1, memberCount: 4, notVotedIds: ["m2", "m3", "m4"] },
    });
    expect(closingNote(v)).toBe(
      "Còn Linh, Tuấn và Khoa chưa chọn. Chốt luôn cũng được, mọi người vẫn xem được kết quả.",
    );
    const two = view({ voteSummary: { votedCount: 2, memberCount: 4, notVotedIds: ["m3", "m4"] } });
    expect(closingNote(two)).toBe(
      "Còn Tuấn và Khoa chưa chọn. Chốt luôn cũng được, mọi người vẫn xem được kết quả.",
    );
  });

  it("ai cũng đã vote → null", () => {
    expect(
      closingNote(view({ voteSummary: { votedCount: 4, memberCount: 4, notVotedIds: [] } })),
    ).toBeNull();
  });
});

describe("pinnedSummary (AC-06.2: ngày, chỗ, ai đi = mọi thành viên)", () => {
  it("chưa chốt → null", () => {
    expect(pinnedSummary(view())).toBeNull();
  });

  it("đã chốt → nhãn ngày, chỗ kèm giá, mọi thành viên đi", () => {
    const v = view({
      trip: {
        slug: "AAAAAAAAAAAAAAAA",
        title: "Vũng Tàu 2N1Đ",
        status: "closed",
        createdAt: "",
        pinnedNote: null,
        pinnedNoteBy: null,
        photoAlbumUrl: null,
        canAddExpense: true,
        tabsOpen: true,
        countdown: null,
        closed: { dateOptionId: "d2", placeOptionId: "p1", closedAt: "2026-11-01T00:00:00Z" },
      },
    });
    expect(pinnedSummary(v)).toEqual({
      destination: null,
      dateLabel: "T7–CN 21–22/11",
      place: {
        name: "Homestay Biển Xanh",
        pricePerNightVnd: 2_800_000,
        url: "https://example.com/bien-xanh",
      },
      memberIds: ["m1", "m2", "m3", "m4"],
    });
  });

  it("đã chốt, không có chỗ → place null", () => {
    const v = view({
      placeOptions: [],
      trip: {
        slug: "AAAAAAAAAAAAAAAA",
        title: "x",
        status: "closed",
        createdAt: "",
        pinnedNote: null,
        pinnedNoteBy: null,
        photoAlbumUrl: null,
        canAddExpense: true,
        tabsOpen: true,
        countdown: null,
        closed: { dateOptionId: "d1", placeOptionId: null, closedAt: "2026-11-01T00:00:00Z" },
      },
    });
    expect(pinnedSummary(v)?.place).toBeNull();
  });
});

describe("chọn giữa nhiều nơi đi (US-33)", () => {
  const base = view();
  const multi = view({
    dateOptions: base.dateOptions.map((o, i) => ({
      ...o,
      destination: ["Vũng Tàu", "Đà Lạt", "Đà Nẵng"][i],
    })),
  });

  it("chọn sẵn nơi nhiều người chọn nhất, không đoán chỗ ở vì có thể thuộc nơi khác", () => {
    expect(defaultClosingChoice(multi)).toEqual({ dateOptionId: "d2", placeOptionId: null });
  });

  it("thẻ ghim có nơi đi đã chốt", () => {
    multi.trip = {
      ...multi.trip,
      status: "closed",
      closed: { dateOptionId: "d2", placeOptionId: null, closedAt: "" },
    };
    expect(pinnedSummary(multi)).toMatchObject({
      destination: "Đà Lạt",
      dateLabel: "T7–CN 21–22/11",
      place: null,
    });
  });
});
