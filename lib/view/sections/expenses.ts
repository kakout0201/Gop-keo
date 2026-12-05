import type { TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

// Khung rỗng do slice 02a tạo; slice 04: khoản chi, canEdit, totals, balances, me.unseenChanges, chấm đỏ tab Chi tiêu.
// Giữ chữ ký hàm để các slice chạy song song không phải sửa build-trip-view.ts.
export function applyExpenses(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  void view;
  void bundle;
  void ctx;
}
