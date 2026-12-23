"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { AvatarMember } from "@/components/MemberAvatar";
import { useHydrated } from "@/components/useHydrated";
import { WhoAreYouSheet } from "@/components/WhoAreYouSheet";

type Props = {
  slug: string;
  members: (AvatarMember & { id: string })[];
  suggestedName?: string;
  onDone?: (name: string) => void;
};

// Mở "Bạn là ai trong nhóm?" chỉ để gắn tên (AC-04.11): không vote, không chuyển trang.
export function PickNameButton({
  slug,
  members,
  suggestedName,
  onDone,
  className,
  children,
}: Props & { className: string; children: ReactNode }) {
  const router = useRouter();
  const ready = useHydrated();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={!ready} onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      <WhoAreYouSheet
        open={open}
        onClose={() => setOpen(false)}
        slug={slug}
        members={members}
        purpose="identity"
        suggestedName={suggestedName}
        onDone={(name) => {
          setOpen(false);
          onDone?.(name);
          router.refresh();
        }}
      />
    </>
  );
}

// Dòng "Bạn chưa chọn tên · Chọn tên của bạn" đầu S3 và S6.
export function PickNameLine(props: Props) {
  return (
    <div className="text-caption text-text-muted">
      Bạn chưa chọn tên ·{" "}
      <PickNameButton {...props} className="min-h-11 font-bold text-primary-text underline">
        Chọn tên của bạn
      </PickNameButton>
    </div>
  );
}
