import { formatVnd } from "@/lib/domain/money";

// "Số dư từng người" ở S8 (PRD R4, AC-10.1): dương = nhận, âm = nợ. Không dùng dấu trừ.
export function balanceText(balanceVnd: number): string {
  if (balanceVnd > 0) return `nhận ${formatVnd(balanceVnd)}`;
  if (balanceVnd < 0) return `nợ ${formatVnd(-balanceVnd)}`;
  return "không nợ ai";
}

export function BalanceList({
  balances,
  nameOf,
  viewerId,
}: {
  balances: { memberId: string; balanceVnd: number }[];
  nameOf: (id: string) => string;
  viewerId: string | null;
}) {
  return (
    <section aria-labelledby="balances-title" className="flex flex-col gap-2">
      <h2 id="balances-title" className="text-heading font-extrabold">
        Số dư từng người
      </h2>
      <ul className="divide-y divide-border rounded-card border border-border bg-surface">
        {balances.map((b) => {
          const mine = b.memberId === viewerId;
          return (
            <li key={b.memberId} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className={mine ? "font-extrabold" : undefined}>
                {nameOf(b.memberId)}
                {mine ? " (bạn)" : ""}
              </span>
              <span className="font-extrabold whitespace-nowrap tabular-nums">
                {balanceText(b.balanceVnd)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
