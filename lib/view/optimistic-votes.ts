import type { TripView } from "@/lib/view/types";

// Phần của TripView mà bảng vote (component client) cần. Chọn rõ từng trường: kiểu TS không cắt dữ liệu, nên truyền
// nguyên TripView là số TK và khoản nợ cũng nằm trong payload gửi xuống máy.
export type VoteView = Pick<
  TripView,
  "trip" | "viewer" | "creatorMemberId" | "members" | "dateOptions" | "placeOptions" | "voteSummary"
>;
export function voteView(view: TripView): VoteView {
  const { trip, viewer, creatorMemberId, members, dateOptions, placeOptions, voteSummary } = view;
  return { trip, viewer, creatorMemberId, members, dateOptions, placeOptions, voteSummary };
}

type VoteFields = Pick<TripView, "dateOptions" | "placeOptions" | "voteSummary">;

// Người vừa gõ tên mới, server chưa trả về id: vẫn phải đếm phiếu của họ.
const NEW_MEMBER = "new-member";

// Số phiếu, "★ Đang dẫn" và "x/y đã vote" theo lựa chọn vừa chạm, không chờ server (AC-04.1).
// meId null = người mới chưa có trong danh sách. Cùng quy tắc với applyVotes (lib/view/sections/votes.ts).
export function withMyVotes(view: VoteView, meId: string | null, mine: Set<string>): VoteFields {
  const id = meId ?? NEW_MEMBER;
  const order = new Map(view.members.map((m, i) => [m.id, i]));
  const apply = <T extends { id: string; voterIds: string[]; leading: boolean }>(options: T[]) => {
    const next = options.map((o) => ({
      ...o,
      voterIds: [...o.voterIds.filter((v) => v !== id), ...(mine.has(o.id) ? [id] : [])].sort(
        (a, b) => (order.get(a) ?? order.size) - (order.get(b) ?? order.size),
      ),
    }));
    const top = Math.max(0, ...next.map((o) => o.voterIds.length));
    return next.map((o) => ({ ...o, leading: top > 0 && o.voterIds.length === top }));
  };
  const others = view.voteSummary.notVotedIds.filter((v) => v !== id);
  const notVotedIds =
    mine.size > 0
      ? others
      : view.members.map((m) => m.id).filter((v) => v === id || others.includes(v));
  const memberCount = view.members.length + (meId ? 0 : 1);
  const missing = notVotedIds.length + (!meId && mine.size === 0 ? 1 : 0);
  return {
    dateOptions: apply(view.dateOptions),
    placeOptions: apply(view.placeOptions),
    voteSummary: { votedCount: memberCount - missing, memberCount, notVotedIds },
  };
}
