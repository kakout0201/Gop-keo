import { formatVnd } from "@/lib/domain/money";
import type { TransferLine } from "@/lib/domain/types";
import { leftTexts } from "@/lib/view/pay-text";

// "Ai trả thêm, ai nhận lại" ở S8 (PRD R4, AC-10.1): số còn lại sau những lần đã chuyển. Không dùng dấu trừ.
export function BalanceList({
  balances,
  transfers,
  nameOf,
  viewerId,
}: {
  balances: { memberId: string; balanceVnd: number }[];
  transfers: TransferLine[];
  nameOf: (id: string) => string;
  viewerId: string | null;
}) {
  return (
    <section aria-labelledby="balances-title" className="flex flex-col gap-2">
      <h2 id="balances-title" className="text-heading font-extrabold">
        Ai trả thêm, ai nhận lại
      </h2>
      <ul className="divide-y divide-border rounded-card border border-border bg-surface">
        {balances.map((b) => {
          const mine = b.memberId === viewerId;
          return (
            <li
              key={b.memberId}
              className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2.5"
            >
              <span className={mine ? "font-extrabold" : undefined}>
                {nameOf(b.memberId)}
                {mine ? " (bạn)" : ""}
              </span>
              <span className="ml-auto flex flex-col items-end">
                {leftTexts(transfers, b.memberId, b.balanceVnd).map((t) => (
                  <span key={t.label} className="whitespace-nowrap">
                    {t.label}
                    {t.vnd ? (
                      <strong className="font-extrabold tabular-nums"> {formatVnd(t.vnd)}</strong>
                    ) : null}
                  </span>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
