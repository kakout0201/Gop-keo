"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { voidPayment } from "@/lib/actions/payments";
import { formatVnd } from "@/lib/domain/money";

export type PaidItem = {
  paymentId: string;
  toName: string;
  kind: "pay" | "refund";
  amountVnd: number;
  time: string; // "21:40"
  byMe: boolean; // tôi đánh dấu (hoàn tác được) hay người nhận đánh dấu đã nhận
};

function useUndo(slug: string, paymentId: string) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const undo = () =>
    startTransition(async () => {
      setError(null);
      const result = await voidPayment({ slug, paymentId }).catch(() => null);
      if (!result) {
        setError("Mất kết nối, bạn thử lại nhé.");
        return;
      }
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      router.refresh();
    });
  return { undo, error, pending };
}

// P14: đã chuyển hết (US-14). Hoàn tác đưa dòng về "Chưa chuyển"; "Xong" về tab Kèo.
export function PaidState({
  slug,
  item,
  allDone,
}: {
  slug: string;
  item: PaidItem;
  allDone: boolean;
}) {
  const { undo, error, pending } = useUndo(slug, item.paymentId);
  const verb = item.kind === "refund" ? "hoàn lại" : "chuyển";
  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label={`Đã ${verb} cho ${item.toName}`}
        className="flex flex-col items-center gap-2 rounded-card border border-border bg-surface px-4 py-6 text-center"
      >
        <span
          aria-hidden="true"
          className="flex size-16 items-center justify-center rounded-full bg-primary-soft text-primary-text"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M5 12l5 5L20 7" />
          </svg>
        </span>
        <span className="rounded-full border border-border px-3 py-0.5 text-caption font-extrabold">
          ✓ {item.byMe ? `Đã ${verb}` : "Đã nhận"} · {item.time}
        </span>
        <p className="text-money font-extrabold whitespace-nowrap tabular-nums">
          {formatVnd(item.amountVnd)}
        </p>
        {item.byMe ? (
          <p>
            Đã ghi nhận bạn {verb} cho <strong>{item.toName}</strong>.
          </p>
        ) : (
          <p>
            <strong>{item.toName}</strong> đánh dấu đã nhận.
          </p>
        )}
        <p className="text-caption text-text-muted">
          {item.byMe ? `${item.toName} sẽ thấy tên bạn trong mục "Đã trả". ` : ""}
          {allDone ? "Bạn không còn nợ ai trong kèo này." : ""}
        </p>
      </section>
      {item.byMe ? (
        <>
          <section className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
            <h2 className="font-extrabold">Bấm nhầm?</h2>
            <p className="text-caption text-text-muted">
              Nếu bạn chưa thật sự {verb} tiền, hãy hoàn tác để {item.toName} không hiểu nhầm.
            </p>
          </section>
          {error ? (
            <p role="alert" className="text-danger">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={undo}
            disabled={pending}
            className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-extrabold disabled:opacity-60"
          >
            {pending ? "Đang hoàn tác…" : "Hoàn tác"}
          </button>
        </>
      ) : null}
      {allDone ? (
        <Link
          href={`/k/${slug}`}
          className="flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary"
        >
          Xong
        </Link>
      ) : null}
    </div>
  );
}

// Dòng gọn cho các lần đã chuyển khi còn dòng khác chưa chuyển.
export function PaidRow({ slug, item }: { slug: string; item: PaidItem }) {
  const { undo, error, pending } = useUndo(slug, item.paymentId);
  const verb = item.kind === "refund" ? "hoàn" : "chuyển";
  return (
    <li className="flex flex-col gap-1 px-4 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span>
          ✓ {item.byMe ? `Đã ${verb} cho` : "Đã nhận bởi"} {item.toName} · {item.time}
        </span>
        <span className="font-extrabold whitespace-nowrap tabular-nums">
          {formatVnd(item.amountVnd)}
        </span>
      </div>
      {item.byMe ? (
        <button
          type="button"
          onClick={undo}
          disabled={pending}
          className="min-h-11 self-start font-extrabold text-primary-text underline disabled:opacity-60"
        >
          Hoàn tác
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : null}
    </li>
  );
}
