import { formatDateRange, formatTime } from "@/lib/domain/text";
import { todayVn } from "@/lib/trip-input";
import type { TripView } from "@/lib/view/types";

type Item = TripView["activity"][number];
const SHOWN = 5;

// Hoạt động của kèo ở cuối tab Chi tiêu (PRD R9): ai, lúc nào, làm gì. Ai có link cũng xem được. Gom theo ngày, chỉ mở sẵn
// 5 dòng mới nhất; phần còn lại nằm trong <details> nên trang tự tải lại không đóng mất.
export function ActivityList({ activity }: { activity: TripView["activity"] }) {
  if (activity.length === 0) return null;
  const [recent, older] = [activity.slice(0, SHOWN), activity.slice(SHOWN)];
  return (
    <section aria-labelledby="activity-title" className="flex flex-col gap-2">
      <h2 id="activity-title" className="text-heading font-extrabold">
        Hoạt động
      </h2>
      <Days items={recent} />
      {older.length ? (
        <details className="group flex flex-col">
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-bold text-primary-text underline [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Xem {older.length} hoạt động trước đó</span>
            <span className="hidden group-open:inline">Thu gọn</span>
          </summary>
          <Days items={older} after={dayOf(recent[recent.length - 1])} />
        </details>
      ) : null}
    </section>
  );
}

const dayOf = (a: Item) => todayVn(new Date(a.createdAt));

// after: ngày của dòng ngay phía trên, trùng thì không lặp lại tên ngày.
function Days({ items, after }: { items: Item[]; after?: string }) {
  const days = new Map<string, Item[]>();
  for (const a of items) days.set(dayOf(a), [...(days.get(dayOf(a)) ?? []), a]);
  return [...days].map(([day, list]) => (
    <div key={day} className="flex flex-col gap-1.5 pb-2">
      {day === after ? null : (
        <h3 className="text-caption font-extrabold text-text-muted-strong">{dayLabel(day)}</h3>
      )}
      <ul className="flex flex-col gap-1.5">
        {list.map((a) => (
          <li key={a.id} className="flex justify-between gap-3 text-caption">
            <span>{a.text}</span>
            <time dateTime={a.createdAt} className="shrink-0 text-text-muted tabular-nums">
              {formatTime(a.createdAt).split(" ")[0]}
            </time>
          </li>
        ))}
      </ul>
    </div>
  ));
}

function dayLabel(day: string): string {
  if (day === todayVn()) return "Hôm nay";
  if (day === todayVn(new Date(Date.now() - 86_400_000))) return "Hôm qua";
  return formatDateRange(day, day);
}
