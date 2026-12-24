import type { TripBundle } from "@/lib/db/load-trip";
import { planDays, tripCountdown } from "@/lib/domain/plan";
import { todayVn } from "@/lib/trip-input";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

// Lịch trình (PRD R18) và nhãn đếm ngược trên thẻ ghim. Chạy sau applyVotes (cần dateOptions).
export function applyPlan(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  const today = todayVn(ctx.now);
  const closed = view.dateOptions.find((o) => o.id === view.trip.closed?.dateOptionId) ?? null;
  view.trip.countdown = closed ? tripCountdown(closed, today) : null;
  view.plan = planDays(
    bundle.planItems.map((i) => ({
      id: i.id,
      dayNo: i.day_no,
      time: i.start_time?.slice(0, 5) ?? null,
      title: i.title,
      note: i.note,
      url: i.url,
      assigneeId: i.assignee_member_id,
      done: i.done,
      version: i.version,
    })),
    closed,
    view.dateOptions,
    today,
  );
}
