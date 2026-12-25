"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { renameMember } from "@/lib/actions/members";
import { BottomSheet } from "@/components/BottomSheet";
import { RemoveMemberConfirm } from "@/components/RemoveMember";

// "Sửa tên" cạnh "Không phải bạn?" (US-31): gõ nhầm lúc vào kèo thì sửa được, phiếu và khoản chi giữ nguyên.
// Cuối bảng có lối tự xóa tên (US-37), để dòng tên ở đầu màn không thêm nút.
export function RenameButton({
  slug,
  name,
  disabled,
  removableId,
  onRemoved,
}: {
  slug: string;
  name: string;
  disabled: boolean;
  removableId: string | null;
  onRemoved: () => void;
}) {
  const router = useRouter();
  const uid = useId();
  const [text, setText] = useState<string | null>(null); // null = đang đóng
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = () => {
    setText(null);
    setError(null);
  };
  useEffect(
    () => () => {
      setText(null);
      setRemoving(false);
    },
    [],
  ); // Next giữ trang đã rời cùng state

  const save = () =>
    startTransition(async () => {
      setError(null);
      const result = await renameMember({ slug, displayName: text }).catch(() => null);
      if (!result?.ok) {
        const fields = result?.error.details?.fieldErrors as Record<string, string[]> | undefined;
        setError(
          fields?.displayName?.[0] ?? result?.error.message ?? "Mất kết nối, bạn thử lại nhé.",
        );
        return;
      }
      close();
      router.refresh();
    });

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setText(name)}
        className="-my-3 py-3 underline disabled:no-underline"
      >
        Sửa tên
      </button>
      <BottomSheet
        open={text !== null}
        onClose={() => !pending && close()}
        labelledBy={`${uid}title`}
      >
        <h2 id={`${uid}title`} className="text-title font-extrabold">
          Sửa tên của bạn
        </h2>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="flex flex-col gap-3 text-body text-text"
        >
          <p className="text-text-muted">Ngày đã chọn, khoản chi và tiền của bạn giữ nguyên.</p>
          <input
            aria-label="Tên mới"
            value={text ?? ""}
            maxLength={30}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}error` : undefined}
            className="h-[52px] w-full rounded-input border-[1.5px] border-border-strong bg-surface px-4"
          />
          {error ? (
            <p id={`${uid}error`} role="alert" className="text-caption font-bold text-danger">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
          >
            {pending ? "Đang lưu…" : "Lưu tên mới"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={close}
            className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
          >
            Thôi
          </button>
          {removableId ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                close();
                setRemoving(true);
              }}
              className="min-h-11 text-caption font-bold text-danger underline"
            >
              Không đi nữa? Xóa tên này khỏi kèo
            </button>
          ) : null}
        </form>
      </BottomSheet>
      <RemoveMemberConfirm
        slug={slug}
        target={removing && removableId ? { id: removableId, name } : null}
        self
        onClose={() => setRemoving(false)}
        onRemoved={onRemoved}
      />
    </>
  );
}
