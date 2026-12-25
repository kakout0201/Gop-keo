"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { releaseClaim } from "@/lib/actions/members";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import type { AvatarMember } from "@/components/MemberAvatar";
import { PickNameLine } from "@/components/PickNameButton";
import { RenameButton } from "@/components/RenameButton";
import { Toast } from "@/components/Toast";
import { WhoAreYouSheet } from "@/components/WhoAreYouSheet";

// Dòng "Bạn là X · Sửa tên · Không phải bạn?" ở S3 và S6 (AC-04.10). Đã nhập tài khoản nhận tiền ở máy không phải máy gốc của tên
// thì báo trước thời gian chờ 24 giờ của R12 (AC-23.7); còn lại đổi luôn. Bỏ tên xong, nơi dùng mở bảng chọn tên (onReleased).
export function ViewerName({
  slug,
  name,
  hasPayoutAccount,
  isOriginDevice,
  removableId,
  disabled = false,
  onReleased,
}: {
  slug: string;
  name: string;
  hasPayoutAccount: boolean;
  isOriginDevice: boolean;
  removableId: string | null; // id của tên này nếu tự xóa được; null = người tạo kèo
  disabled?: boolean; // phiếu đang lưu: đổi tên lúc này thì phiếu rơi sang tên khác
  onReleased: () => void;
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
      onReleased();
      router.refresh();
    });
  };

  return (
    <>
      <div className="text-caption text-text-muted">
        Bạn là <b className="text-text">{name}</b> ·{" "}
        {isOriginDevice ? (
          <>
            <RenameButton
              slug={slug}
              name={name}
              disabled={pending || disabled}
              removableId={removableId}
              onRemoved={onReleased}
            />{" "}
            ·{" "}
          </>
        ) : null}
        <button
          type="button"
          className="-my-3 min-w-11 py-3 underline disabled:no-underline"
          disabled={pending || disabled}
          onClick={hasPayoutAccount && !isOriginDevice ? () => setAsking(true) : release}
        >
          {pending ? "Đang đổi…" : "Không phải bạn?"}
        </button>
      </div>
      <ConfirmDialog
        open={asking}
        title="Chọn tên khác?"
        body={`Nếu sau này chọn lại tên ${name}, máy này phải đợi 24 giờ mới đổi được tài khoản nhận tiền.`}
        confirmLabel={pending ? "Đang đổi…" : "Chọn tên khác"}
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

// Dòng tên ở S6. Giữ bảng chọn tên ở đây vì bỏ tên xong thì ViewerName bị thay bằng PickNameLine.
export function ViewerLine({
  slug,
  members,
  suggestedName,
  me,
}: {
  slug: string;
  members: (AvatarMember & { id: string })[];
  suggestedName?: string;
  me: {
    name: string;
    hasPayoutAccount: boolean;
    isOriginDevice: boolean;
    removableId: string | null;
  } | null;
}) {
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  return (
    <>
      {me ? (
        <ViewerName slug={slug} {...me} onReleased={() => setPicking(true)} />
      ) : (
        <PickNameLine slug={slug} members={members} suggestedName={suggestedName} />
      )}
      <WhoAreYouSheet
        open={picking && !me} // có tên rồi (chọn ở trang khác) thì không che trang nữa
        onClose={() => setPicking(false)}
        slug={slug}
        members={members}
        purpose="identity"
        suggestedName={suggestedName}
        onDone={() => {
          setPicking(false);
          router.refresh();
        }}
      />
    </>
  );
}
