import { formatDateRange } from "@/lib/domain/text";
import type { TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

// Slice 02b: lựa chọn ngày/chỗ, người vote, "★ Đang dẫn", tóm tắt vote, chấm đỏ tab Kèo (PRD R2, R10).
export function applyVotes(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  const order = new Map(bundle.members.map((m) => [m.id, m.join_order]));
  const votersOf = (votes: TripBundle["dateVotes"], optionId: string) =>
    votes
      .filter((v) => v.option_id === optionId && order.has(v.member_id))
      .map((v) => v.member_id)
      .sort((a, b) => order.get(a)! - order.get(b)!);

  // Ngày sớm trước (đã xếp ở truy vấn); hai nơi cùng ngày thì theo tên để thứ tự không đổi giữa hai lần tải.
  const byDate = [...bundle.dateOptions].sort(
    (a, b) =>
      a.start_date.localeCompare(b.start_date) ||
      (a.destination ?? "").localeCompare(b.destination ?? "", "vi"),
  );
  const dates = byDate.map((o) => ({
    id: o.id,
    destination: o.destination,
    start: o.start_date,
    end: o.end_date,
    label: formatDateRange(o.start_date, o.end_date),
    voterIds: votersOf(bundle.dateVotes, o.id),
    leading: false,
  }));
  const places = bundle.placeOptions.map((o) => ({
    id: o.id,
    name: o.name,
    pricePerNightVnd: o.price_per_night_vnd || null, // kèo cũ có thể lưu 0: coi như chưa có giá
    url: o.url,
    voterIds: votersOf(bundle.placeVotes, o.id),
    leading: false,
  }));
  // "★ Đang dẫn": mọi lựa chọn có số phiếu cao nhất (> 0); hòa thì gắn cả hai.
  for (const options of [dates, places]) {
    const top = Math.max(0, ...options.map((o) => o.voterIds.length));
    for (const option of options) option.leading = top > 0 && option.voterIds.length === top;
  }
  view.dateOptions = dates;
  view.placeOptions = places;

  const voted = new Set([...bundle.dateVotes, ...bundle.placeVotes].map((v) => v.member_id));
  for (const member of view.members) member.hasVoted = voted.has(member.id);
  view.voteSummary = {
    votedCount: view.members.filter((m) => m.hasVoted).length,
    memberCount: view.members.length,
    notVotedIds: view.members.filter((m) => !m.hasVoted).map((m) => m.id),
  };
  if (view.me && ctx.viewerMemberId) {
    view.me.dots.keo = view.trip.status === "voting" && !voted.has(ctx.viewerMemberId);
  }
}
