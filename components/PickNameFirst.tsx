"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { WhoAreYouSheet } from "@/components/WhoAreYouSheet";
import type { AvatarMember } from "@/components/MemberAvatar";

// S7/S10 khi máy chưa chọn tên (R9: thêm khoản chi, xem nợ cần chọn tên trước). Chọn xong tải lại trang.
export function PickNameFirst({
  slug,
  members,
  purpose = "expense",
  text = "Chọn tên của bạn trước để ghi khoản chi. Không cần mật khẩu.",
  suggestedName,
}: {
  slug: string;
  members: (AvatarMember & { id: string })[];
  purpose?: "expense" | "debt";
  text?: string;
  suggestedName?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-4">
      <p>{text}</p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
      >
        Chọn tên của bạn
      </button>
      <WhoAreYouSheet
        open={open}
        onClose={() => setOpen(false)}
        slug={slug}
        members={members}
        purpose={purpose}
        suggestedName={suggestedName}
        onDone={() => {
          setOpen(false);
          router.refresh();
        }}
      />
    </div>
  );
}
