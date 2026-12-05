import type { TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

// Khung rỗng do slice 02a tạo; slice 05/06: transfers, progress, me.toPay/toReceive, accounts, payoutAccount, breakdown, canEditPayoutAccount, chấm đỏ tab Trả tiền.
// Giữ chữ ký hàm để các slice chạy song song không phải sửa build-trip-view.ts.
export function applyPayments(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  void view;
  void bundle;
  void ctx;
}
