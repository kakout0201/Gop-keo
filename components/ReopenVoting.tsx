"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reopenVoting } from "@/lib/actions/trip";
import { ConfirmDialog } from "@/components/ConfirmDialog";

// S6: người tạo cho cả nhóm chọn lại (US-07, AC-07.1).
export function ReopenVoting({ slug, multi }: { slug: string; multi: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
      >
        {multi ? "Chọn lại nơi đi và ngày" : "Chọn lại ngày đi"}
      </button>
      <ConfirmDialog
        open={open}
        title="Cho cả nhóm chọn lại?"
        body={`Kèo quay về bước ${multi ? "chọn nơi đi và ngày" : "chọn ngày"}. Lựa chọn của mọi người, chi tiêu và lịch trình vẫn giữ nguyên.`}
        confirmLabel="Mở lại"
        pending={pending}
        error={error}
        onConfirm={confirm}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
