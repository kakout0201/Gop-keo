import type { TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import { buildCore } from "@/lib/view/sections/core";
import { applyClosing } from "@/lib/view/sections/closing";
import { applyExpenses } from "@/lib/view/sections/expenses";
import { applyPayments } from "@/lib/view/sections/payments";
import { applyPlan } from "@/lib/view/sections/plan";
import { applyVotes } from "@/lib/view/sections/votes";
import type { TripView } from "@/lib/view/types";

// Ghép TripView từ dữ liệu đã đọc. Thuần (không I/O) để test được; mỗi slice điền phần của mình trong sections/*.
export function buildTripView(bundle: TripBundle, ctx: ViewContext): TripView {
  const view = buildCore(bundle, ctx);
  applyVotes(view, bundle, ctx);
  applyClosing(view, bundle, ctx);
  applyExpenses(view, bundle, ctx);
  applyPayments(view, bundle, ctx);
  applyPlan(view, bundle, ctx);
  view.trip.canAddExpense = view.trip.status === "closed" || view.expenses.length > 0;
  // transfers: mở lại rồi xóa hết khoản chi vẫn có thể còn dòng hoàn tiền phải thấy được.
  view.trip.tabsOpen =
    view.trip.canAddExpense ||
    view.transfers.length > 0 ||
    view.plan.some((d) => d.items.length > 0);
  return view;
}
