"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { removeMember } from "@/lib/actions/members";
import { BottomSheet } from "@/components/BottomSheet";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MemberAvatar, type AvatarMember } from "@/components/MemberAvatar";
import { Toast } from "@/components/Toast";

// Hỏi lại rồi xóa một tên khỏi kèo (US-37). self = xóa tên của chính mình.
export function RemoveMemberConfirm({
  slug,
  target,
  self = false,
  onClose,
  onRemoved,
}: {
  slug: string;
  target: { id: string; name: string } | null; // null = đang đóng
  self?: boolean;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false); // chạm đúp "Xóa tên"
  // Chạm đúp vào tên trong bảng: cú thứ hai rơi đúng nút "Xóa tên" vừa hiện, nên nút chờ một nhịp mới bấm được.
  const [ready, setReady] = useState(false);
  const targetId = target?.id;
  useEffect(() => {
    if (!targetId) return;
    const timer = setTimeout(() => setReady(true), 400);
    return () => {
      clearTimeout(timer);
      setReady(false);
      setError(null);
    };
  }, [targetId]);
  const remove = () => {
    if (busy.current) return;
    busy.current = true;
    startTransition(async () => {
      setError(null);
      const result = await removeMember({ slug, memberId: targetId }).catch(() => null);
      busy.current = false;
      if (result) router.refresh(); // cả khi bị chặn: có thể người khác vừa xóa tên này rồi
      if (!result?.ok) {
        setError(result?.error.message ?? "Mất kết nối, chưa xóa được. Bạn thử lại nhé.");
        return;
      }
      onClose();
      onRemoved();
    });
  };
  const name = target?.name ?? "";
  return (
    <ConfirmDialog
      open={target !== null}
      title={`Xóa tên ${name} khỏi kèo?`}
      body={
        self
          ? "Các ngày và chỗ ở bạn đã chọn cũng bị xóa, không lấy lại được. Muốn vào lại thì ghi tên từ đầu."
          : `Các ngày và chỗ ở ${name} đã chọn cũng bị xóa, không lấy lại được. Cả nhóm thấy việc này trong hoạt động của kèo.`
      }
      confirmLabel={pending && !error ? "Đang xóa…" : "Xóa tên"}
      pending={pending || !ready}
      error={error}
      onConfirm={remove}
      onClose={() => !busy.current && onClose()} // không dùng pending: nó còn bật tới khi tải lại xong
    />
  );
}

// Lối vào của người tạo kèo ở S3 và S6: chọn tên cần xóa trong một bảng, không bày nút xóa cạnh từng người.
export function RemoveMemberButton({
  slug,
  members,
}: {
  slug: string;
  members: (AvatarMember & { id: string })[]; // không có người tạo kèo
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(
    () => () => {
      setOpen(false);
      setTarget(null);
    },
    [],
  ); // Next giữ trang đã rời cùng state

  return (
    <>
      {members.length ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-11 items-center justify-center font-bold text-primary-text underline"
        >
          Xóa tên khỏi kèo
        </button>
      ) : null}
      <BottomSheet open={open} onClose={() => setOpen(false)} labelledBy={titleId}>
        <h2 id={titleId} className="text-title font-extrabold">
          Xóa tên ai khỏi kèo?
        </h2>
        <p className="text-body text-text-muted">
          Dùng khi có tên bấm nhầm, hoặc có người không đi nữa. Chạm vào tên cần xóa.
        </p>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setOpen(false);
                setTarget({ id: m.id, name: m.name });
              }}
              className="flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-border-strong bg-surface py-1 pr-4 pl-1.5 text-left font-bold"
            >
              <MemberAvatar member={m} />
              {m.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
        >
          Thôi
        </button>
      </BottomSheet>
      <RemoveMemberConfirm
        slug={slug}
        target={target}
        onClose={() => setTarget(null)}
        onRemoved={() => setToast(`Đã xóa tên ${target?.name} khỏi kèo.`)}
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
