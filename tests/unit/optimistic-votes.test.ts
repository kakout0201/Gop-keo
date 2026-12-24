import { describe, expect, it } from "vitest";
import { voteView, withMyVotes } from "@/lib/view/optimistic-votes";
import type { TripView } from "@/lib/view/types";

// Hùng và Tuấn trong kèo; Tuấn đã vote ngày d1.
const view = {
  members: [{ id: "hung" }, { id: "tuan" }],
  dateOptions: [
    { id: "d1", voterIds: ["tuan"], leading: true },
    { id: "d2", voterIds: [], leading: false },
  ],
  placeOptions: [],
  voteSummary: { votedCount: 1, memberCount: 2, notVotedIds: ["hung"] },
} as unknown as TripView;
const counts = (r: ReturnType<typeof withMyVotes>) => r.dateOptions.map((o) => o.voterIds.length);

describe("withMyVotes", () => {
  it("chạm phiếu đầu tiên: phiếu, người đang dẫn và số người đã vote đổi ngay", () => {
    const r = withMyVotes(view, "hung", new Set(["d1", "d2"]));
    expect(r.dateOptions.map((o) => o.voterIds)).toEqual([["hung", "tuan"], ["hung"]]);
    expect(r.dateOptions.map((o) => o.leading)).toEqual([true, false]);
    expect(r.voteSummary).toEqual({ votedCount: 2, memberCount: 2, notVotedIds: [] });
  });

  it("bỏ phiếu cuối cùng: trở lại chưa vote, không còn ai đang dẫn", () => {
    const r = withMyVotes(view, "tuan", new Set());
    expect(counts(r)).toEqual([0, 0]);
    expect(r.dateOptions.some((o) => o.leading)).toBe(false);
    expect(r.voteSummary).toEqual({
      votedCount: 0,
      memberCount: 2,
      notVotedIds: ["hung", "tuan"],
    });
  });

  it("server đã khớp: không đếm hai lần", () => {
    const r = withMyVotes(view, "tuan", new Set(["d1"]));
    expect(counts(r)).toEqual([1, 0]);
    expect(r.voteSummary).toEqual(view.voteSummary);
  });

  it("người mới chưa có trong danh sách: tính thêm một người", () => {
    const r = withMyVotes(view, null, new Set(["d2"]));
    expect(counts(r)).toEqual([1, 1]);
    expect(r.voteSummary).toEqual({ votedCount: 2, memberCount: 3, notVotedIds: ["hung"] });
  });
});

describe("★ Nhiều người chọn nhất (R2)", () => {
  const withPlaces = (...places: [string, string[]][]) =>
    ({
      ...view,
      dateOptions: [{ id: "d1", voterIds: ["tuan", "hung"] }],
      placeOptions: places.map(([destination, voterIds], i) => ({
        id: `p${i}`,
        destination,
        voterIds,
      })),
    }) as unknown as TripView;

  it("một lựa chọn, hoặc cả nhóm bằng nhau, thì không gắn sao; chỗ ở chỉ so trong cùng nơi đi", () => {
    const r = withMyVotes(
      withPlaces(["Đà Lạt", ["tuan"]], ["Đà Lạt", []], ["Vũng Tàu", ["tuan"]], ["Huế", []]),
      "hung",
      new Set(["d1"]),
    );
    expect(r.dateOptions.map((o) => o.leading)).toEqual([false]);
    expect(r.placeOptions.map((o) => o.leading)).toEqual([true, false, false, false]);
  });
});

describe("voteView", () => {
  it("không đưa số TK, số dư, khoản chi hay hoạt động xuống component client", () => {
    const full = {
      ...view,
      trip: { slug: "s", title: "t", status: "voting", createdAt: "" },
      viewer: { memberId: "tuan", isCreator: false, isOriginDevice: true },
      creatorMemberId: "hung",
      accounts: { hung: { accountNumber: "000011112222" } },
      me: { payoutAccount: { accountNumber: "000011112222" } },
      expenses: [{ id: "e1" }],
      balances: [],
      transfers: [],
      activity: [],
    } as unknown as TripView;
    expect(Object.keys(voteView(full)).sort()).toEqual([
      "creatorMemberId",
      "dateOptions",
      "members",
      "placeOptions",
      "trip",
      "viewer",
      "voteSummary",
    ]);
    expect(JSON.stringify(voteView(full))).not.toContain("000011112222");
  });
});
