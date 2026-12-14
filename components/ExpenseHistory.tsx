import type { ExpenseEvent } from "@/lib/domain/changes";
import { formatVnd } from "@/lib/domain/money";
import { formatTime } from "@/lib/domain/text";
import { historyChanges } from "@/lib/view/expense-text";

// "Lịch sử" của một khoản chi (US-11, AC-11.4): mỗi lần thêm/sửa — ai, lúc nào, trước → sau. Mới nhất trên cùng.
export function ExpenseHistory({
  events,
  nameOf,
}: {
  events: ExpenseEvent[];
  nameOf: (id: string) => string;
}) {
  if (events.length === 0) return null;
  return (
    <section id="lich-su" aria-labelledby="history-title" className="flex flex-col gap-2">
      <h2 id="history-title" className="text-heading font-extrabold">
        Lịch sử
      </h2>
      <ol className="flex flex-col gap-2">
        {events
          .slice()
          .reverse()
          .map((e) => {
            const actor = nameOf(e.actorId);
            const time = formatTime(e.at);
            const changes = historyChanges(e.before, e.after, nameOf);
            return (
              <li key={e.id} className="rounded-card border border-border bg-surface px-4 py-3">
                <p className="font-bold">
                  {e.kind === "expense_created"
                    ? `${actor} thêm khoản ${e.after?.title ?? ""} ${formatVnd(e.after?.amountVnd ?? 0)}`
                    : e.kind === "expense_deleted"
                      ? `${actor} xóa khoản này`
                      : `${actor} sửa khoản này`}{" "}
                  <span className="font-normal text-text-muted">lúc {time}</span>
                </p>
                {changes.length > 0 ? (
                  <ul className="mt-1 text-caption text-text-muted">
                    {changes.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
      </ol>
    </section>
  );
}
