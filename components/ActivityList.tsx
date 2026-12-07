import { formatTime } from "@/lib/domain/text";
import type { TripView } from "@/lib/view/types";

// Hoạt động của kèo ở cuối tab Chi tiêu (PRD R9): ai, lúc nào, làm gì. Ai có link cũng xem được.
export function ActivityList({ activity }: { activity: TripView["activity"] }) {
  if (activity.length === 0) return null;
  return (
    <section aria-labelledby="activity-title" className="flex flex-col gap-2">
      <h2 id="activity-title" className="text-heading font-extrabold">
        Hoạt động
      </h2>
      <ul className="flex flex-col gap-1.5">
        {activity.map((a) => (
          <li key={a.id} className="flex justify-between gap-3 text-caption">
            <span>{a.text}</span>
            <time dateTime={a.createdAt} className="shrink-0 text-text-muted tabular-nums">
              {formatTime(a.createdAt)}
            </time>
          </li>
        ))}
      </ul>
    </section>
  );
}
