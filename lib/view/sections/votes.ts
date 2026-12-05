import type { TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

// Khung rỗng do slice 02a tạo; slice 02b: lựa chọn ngày/chỗ, người vote, ★ Đang dẫn, voteSummary, members.hasVoted, chấm đỏ tab Kèo.
// Giữ chữ ký hàm để các slice chạy song song không phải sửa build-trip-view.ts.
export function applyVotes(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  void view;
  void bundle;
  void ctx;
}
