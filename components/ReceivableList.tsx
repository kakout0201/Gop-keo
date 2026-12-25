"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MemberAvatar, type AvatarMember } from "@/components/MemberAvatar";
import { disputePayment, markReceived, voidPayment } from "@/lib/actions/payments";
import { formatVnd } from "@/lib/domain/money";

export type ReceivableRow = {
  member: AvatarMember & { id: string };
  kind: "pay" | "refund";
  remainingVnd: number; // > 0: chưa trả đủ
  paidVnd: number;
  last: null | { paymentId: string; method: "sent" | "received"; byMe: boolean; amountVnd: number };
};

type Pending =
  | { type: "received"; row: ReceivableRow }
  | { type: "dispute"; row: ReceivableRow }
  | { type: "undo"; row: ReceivableRow }
  | null;

// S11 "Chưa trả bạn" / "Đã trả bạn" (US-15, US-19, US-21, P15). Mỗi thao tác có hộp xác nhận.
export function ReceivableList({
  slug,
  rows,
  myName,
}: {
  slug: string;
  rows: ReceivableRow[];
  myName: string;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const unpaid = rows.filter((r) => r.remainingVnd > 0);
  const paid = rows.filter((r) => r.remainingVnd === 0);

  const run = () =>
    startTransition(async () => {
      if (!confirm) return;
      setError(null);
      const { row } = confirm;
      const call =
        confirm.type === "received"
          ? markReceived({
              slug,
              fromMemberId: row.member.id,
              kind: row.kind,
              expectedAmountVnd: row.remainingVnd,
            })
          : confirm.type === "dispute"
            ? disputePayment({ slug, paymentId: row.last!.paymentId })
            : voidPayment({ slug, paymentId: row.last!.paymentId });
      const result = await call.catch(() => null);
      if (!result) {
        setError("Mất kết nối, bạn thử lại nhé.");
        return;
      }
      if (!result.ok) {
        setError(result.error.message);
        router.refresh();
        return;
      }
      setConfirm(null);
      router.refresh();
    });

  const dialog =
    confirm?.type === "received"
      ? {
          title: "Đánh dấu đã nhận?",
          body: `Bạn đã nhận ${formatVnd(confirm.row.remainingVnd)} từ ${confirm.row.member.name} (tiền mặt hoặc chuyển khoản).`,
          label: "Đã nhận",
        }
      : confirm?.type === "dispute"
        ? {
            title: "Chưa nhận được?",
            body: `Bạn chưa thấy ${formatVnd(confirm.row.last!.amountVnd)} từ ${confirm.row.member.name} trong tài khoản?`,
            label: "Chưa nhận được",
          }
        : {
            title: "Hoàn tác?",
            body:
              confirm && confirm.row.remainingVnd > 0
                ? `Bỏ lần đã nhận ${formatVnd(confirm.row.last!.amountVnd)} từ ${confirm.row.member.name}.`
                : `${confirm?.row.member.name ?? ""} sẽ quay lại "Chưa trả bạn".`,
            label: "Hoàn tác",
          };

  // Lần chuyển gần nhất của dòng (kể cả dòng mới trả một phần): "Hoàn tác" lần tôi tự ghi "Đã nhận",
  // "Chưa nhận được" cho lần người trả tự đánh dấu (US-19, US-21). Còn thiếu thì ghi số của lần trước, không thì tưởng
  // nút nói về khoản còn thiếu (AC-21.5).
  const lastActions = (r: ReceivableRow) => {
    const before = r.last && r.remainingVnd > 0 ? ` ${formatVnd(r.last.amountVnd)} lần trước` : "";
    return r.last?.method === "received" && r.last.byMe ? (
      <div className="flex items-center justify-between gap-3">
        <span className="text-caption text-text-muted">
          {myName} đánh dấu đã nhận{before}
        </span>
        <button
          type="button"
          onClick={() => setConfirm({ type: "undo", row: r })}
          className="min-h-11 shrink-0 font-extrabold text-primary-text underline"
        >
          Hoàn tác
        </button>
      </div>
    ) : r.last?.method === "sent" ? (
      <button
        type="button"
        onClick={() => setConfirm({ type: "dispute", row: r })}
        className="min-h-11 self-start font-extrabold text-danger underline"
      >
        Chưa nhận được{before}
      </button>
    ) : null;
  };

  return (
    <>
      <section aria-labelledby="unpaid-title" className="flex flex-col gap-2">
        <h2 id="unpaid-title" className="text-heading font-extrabold">
          Chưa trả bạn ({unpaid.length})
        </h2>
        {unpaid.length ? (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {unpaid.map((r) => (
              <li key={`${r.member.id}-${r.kind}`} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="inline-flex">
                    <MemberAvatar member={r.member} size={32} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span>
                      {r.member.name}
                      {r.kind === "refund" ? " · hoàn lại" : ""}
                    </span>
                    <span className="font-extrabold whitespace-nowrap tabular-nums">
                      {formatVnd(r.remainingVnd)}
                    </span>
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirm({ type: "received", row: r })}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full border-[1.5px] border-border-strong px-3 font-extrabold"
                  >
                    Đã nhận
                  </button>
                  <Link
                    href={`/k/${slug}/tra-tien/nhac?ai=${r.member.id}`}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full border-[1.5px] border-border-strong px-3 font-extrabold"
                  >
                    Xem tin nhắc
                  </Link>
                </div>
                {r.paidVnd > 0 ? lastActions(r) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-card border border-border bg-surface px-4 py-3">
            Mọi người đã trả đủ cho bạn.
          </p>
        )}
      </section>

      {paid.length ? (
        <section aria-labelledby="paid-title" className="flex flex-col gap-2">
          <h2 id="paid-title" className="text-heading font-extrabold">
            Đã trả bạn ({paid.length})
          </h2>
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {paid.map((r) => (
              <li key={`${r.member.id}-${r.kind}`} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="inline-flex">
                    <MemberAvatar member={r.member} size={32} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span>
                      {r.member.name}
                      {r.kind === "refund" ? " · hoàn lại" : ""}
                    </span>
                    <span className="font-extrabold whitespace-nowrap tabular-nums">
                      {formatVnd(r.paidVnd)}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border border-border px-2.5 py-0.5 text-caption font-extrabold">
                    ✓ {r.last?.method === "received" ? "Đã nhận" : "Đã chuyển"}
                  </span>
                </div>
                {lastActions(r)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {rows.some((r) => r.paidVnd > 0 && r.last?.method === "sent") ? (
        <p className="text-caption text-text-muted">
          &quot;Đã chuyển&quot; do người trả tự đánh dấu. Bạn nên kiểm tra lại trong app ngân hàng.
        </p>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={dialog.title}
        body={dialog.body}
        confirmLabel={dialog.label}
        pending={pending}
        error={error}
        onConfirm={run}
        onClose={() => {
          setConfirm(null);
          setError(null);
        }}
      />
    </>
  );
}
