"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { releaseClaim } from "@/lib/actions/members";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RenameButton } from "@/components/RenameButton";
import { Toast } from "@/components/Toast";

// Dòng "Bạn đang … với tên X · đổi" ở S3 và S6 (AC-04.10). Đã nhập tài khoản nhận tiền ở máy không phải máy gốc của tên
// thì báo trước thời gian chờ 24 giờ của R12 (AC-23.7); còn lại đổi luôn.
export function ViewerName({
  slug,
  label,
  name,
  hasPayoutAccount,
  isOriginDevice,
  disabled = false,
  onReleased,
}: {
  slug: string;
  label: string;
  name: string;
  hasPayoutAccount: boolean;
  isOriginDevice: boolean;
  disabled?: boolean; // phiếu đang lưu: đổi tên lúc này thì phiếu rơi sang tên khác
  onReleased?: () => void;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const release = () => {
    setError(null);
    startTransition(async () => {
      const result = await releaseClaim({ slug }).catch(() => null);
      if (!result?.ok) {
        setError(result ? result.error.message : "Mất kết nối, bạn thử lại nhé.");
        return;
      }
      setAsking(false); // đóng hộp ngay, không đợi refresh xong mới unmount (mạng chậm)
      onReleased?.();
      router.refresh();
    });
  };

  return (
    <>
      <div className="text-caption text-text-muted">
        {label} <b className="text-text">{name}</b> ·{" "}
        {isOriginDevice ? (
          <>
            <RenameButton slug={slug} name={name} disabled={pending || disabled} /> ·{" "}
          </>
        ) : null}
        <button
          type="button"
          className="-my-3 min-w-11 py-3 underline disabled:no-underline"
          disabled={pending || disabled}
          onClick={hasPayoutAccount && !isOriginDevice ? () => setAsking(true) : release}
        >
          {pending ? "đang đổi…" : "đổi"}
        </button>
      </div>
      <ConfirmDialog
        open={asking}
        title="Đổi sang tên khác?"
        body={`Nếu sau này chọn lại tên ${name}, máy này phải đợi 24 giờ mới đổi được tài khoản nhận tiền.`}
        confirmLabel={pending ? "Đang đổi…" : "Đổi tên"}
        pending={pending}
        error={error}
        onConfirm={release}
        onClose={() => {
          setAsking(false);
          setError(null);
        }}
      />
      <Toast message={asking ? null : error} onDone={() => setError(null)} />
    </>
  );
}
