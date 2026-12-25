"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markChangesSeen } from "@/lib/actions/expenses";
import type { ExpenseChangesBanner } from "@/lib/domain/changes";
import { formatVnd } from "@/lib/domain/money";
import { bannerItemText, joinNames, othersLine } from "@/lib/view/expense-text";

// Banner thay đổi chi tiêu (P11, PRD R10): mỗi thay đổi một dòng (mới nhất trên cùng), phần của tôi trước/sau,
// thay đổi với người khác, nút "Đã hiểu" (mốc theo thành viên → mất trên mọi máy của tôi).
export function ChangesBanner({
  slug,
  banner,
  members,
  removed,
  viewerId,
}: {
  slug: string;
  banner: ExpenseChangesBanner;
  members: { id: string; name: string }[];
  removed: { id: string; name: string }[]; // tên đã xóa khỏi kèo
  viewerId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Mốc đã bấm "Đã hiểu" trên máy này: ẩn ngay, không chờ tải lại trang.
  const [seenUpTo, setSeenUpTo] = useState(0);
  const nameOf = (id: string) => [...members, ...removed].find((m) => m.id === id)?.name ?? "Ai đó";

  const changed = new Set(banner.others.flatMap((g) => g.memberIds));
  const unchanged = members.filter((m) => m.id !== viewerId && !changed.has(m.id));
  const oweChanged = banner.myOweBeforeVnd !== banner.myOweNowVnd;

  const seen = () =>
    startTransition(async () => {
      setError(null);
      try {
        const result = await markChangesSeen({ slug, upToEventId: banner.upToEventId });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
      } catch {
        setError("Mất kết nối, bạn thử lại nhé.");
        return;
      }
      setSeenUpTo(banner.upToEventId);
      router.refresh();
    });

  if (seenUpTo >= banner.upToEventId) return null;
  return (
    <section aria-label="Thay đổi chi tiêu" className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2 rounded-card border border-border-strong bg-surface px-4 py-3">
        {banner.items.map((item) => (
          <li key={item.eventId} className="flex gap-2.5">
            <svg
              aria-hidden="true"
              className="mt-1 shrink-0 text-primary-text"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
            </svg>
            <span>{bannerItemText(item, nameOf)}</span>
          </li>
        ))}
      </ul>

      {oweChanged || banner.myPaidVnd > 0 || banner.refund || banner.extraToPayVnd ? (
        <div className="flex flex-col gap-2 rounded-card border-2 border-primary-line bg-surface px-4 py-3">
          <h2 className="font-extrabold">Thay đổi với bạn</h2>
          {oweChanged && banner.myOweBeforeVnd === 0 ? (
            <p className="flex justify-between gap-3">
              <span>Bạn cần trả</span>
              <span className="font-extrabold whitespace-nowrap tabular-nums">
                {formatVnd(banner.myOweNowVnd)}
              </span>
            </p>
          ) : oweChanged ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-input bg-background px-3 py-2">
                <p className="text-caption text-text-muted">Trước thay đổi này</p>
                <p className="font-extrabold text-text-muted tabular-nums line-through">
                  {formatVnd(banner.myOweBeforeVnd)}
                </p>
              </div>
              <div className="rounded-input bg-background px-3 py-2">
                <p className="text-caption text-text-muted">Bây giờ bạn trả</p>
                <p className="font-extrabold tabular-nums">{formatVnd(banner.myOweNowVnd)}</p>
              </div>
            </div>
          ) : null}
          {banner.myPaidVnd > 0 ? (
            <p className="flex justify-between gap-3">
              <span>Bạn đã chuyển</span>
              <span className="font-extrabold tabular-nums">{formatVnd(banner.myPaidVnd)}</span>
            </p>
          ) : null}
          {banner.refund ? (
            <div className="flex flex-col gap-1 border-t border-border pt-2">
              <p>Bạn được hoàn lại</p>
              <p className="text-money font-extrabold tabular-nums">
                {formatVnd(banner.refund.amountVnd)}
              </p>
              <p className="text-caption text-text-muted">
                {nameOf(banner.refund.fromId)} sẽ chuyển lại cho bạn khoản này. Bạn sẽ thấy ở tab
                Trả tiền.
              </p>
            </div>
          ) : null}
          {banner.extraToPayVnd ? (
            <p className="flex justify-between gap-3 border-t border-border pt-2">
              <span>Bạn cần chuyển thêm</span>
              <span className="font-extrabold tabular-nums">{formatVnd(banner.extraToPayVnd)}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {banner.others.length > 0 ? (
        <div className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
          <h2 className="font-extrabold">Thay đổi với người khác</h2>
          {banner.others.map((g) => (
            <p key={g.deltaVnd}>{othersLine(g, nameOf)}</p>
          ))}
          {unchanged.length > 0 && !banner.items.some((i) => i.kind === "created") ? (
            <p className="text-caption text-text-muted">
              {joinNames(unchanged.map((m) => m.name))} không thay đổi.
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="font-bold text-danger">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={seen}
        disabled={pending}
        className="flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary disabled:opacity-60"
      >
        Đã hiểu
      </button>
    </section>
  );
}
