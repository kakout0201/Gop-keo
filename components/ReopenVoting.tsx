"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { reopenVoting } from "@/lib/actions/trip";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Toast } from "@/components/Toast";

// S6: nút "Mở lại vote" của người tạo (US-07, AC-07.1) + toast "Chốt kèo rồi!" ngay sau khi chốt (P08).
export function ReopenVoting({
  slug,
  canReopen,
  justClosed,
}: {
  slug: string;
  canReopen: boolean;
  justClosed: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(
    justClosed ? "Chốt kèo rồi! Cả nhóm đã thấy thẻ này." : null,
  );
  const [pending, startTransition] = useTransition();

  // Bỏ "?da-chot=1" khỏi địa chỉ sau khi đã hiện toast, để tải lại hay chia sẻ link không hiện lại "Chốt kèo rồi!".
  useEffect(() => {
    if (justClosed) router.replace(`/k/${slug}`, { scroll: false });
  }, [justClosed, router, slug]);

  const confirm = () =>
    startTransition(async () => {
      setError(null);
      const result = await reopenVoting({ slug }).catch(() => null);
      if (!result) {
        setError("Mất kết nối, chưa mở lại được. Bạn thử lại nhé.");
        return;
      }
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setOpen(false);
      router.replace(`/k/${slug}`);
      router.refresh();
    });

  return (
    <>
      {canReopen ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
        >
          Mở lại vote
        </button>
      ) : null}
      <ConfirmDialog
        open={open}
        title="Mở lại vote?"
        body="Thẻ đã chốt sẽ gỡ đi, phiếu cũ giữ nguyên và mọi người vote tiếp được. Chi tiêu không đổi."
        confirmLabel="Mở lại"
        pending={pending}
        error={error}
        onConfirm={confirm}
        onClose={() => setOpen(false)}
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
