"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { WhoAreYouSheet } from "@/components/WhoAreYouSheet";
import type { AvatarMember } from "@/components/MemberAvatar";

// P18 → P19 → S10 (US-20, AC-13.7): người mới chạm "Xem mình cần trả bao nhiêu", chạm tên, tới thẳng tab Trả tiền.
export function ViewMyDebtButton({
  slug,
  members,
  suggestedName,
}: {
  slug: string;
  members: (AvatarMember & { id: string })[];
  suggestedName?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
      >
        Xem mình cần trả bao nhiêu
      </button>
      <WhoAreYouSheet
        open={open}
        onClose={() => setOpen(false)}
        slug={slug}
        members={members}
        purpose="debt"
        suggestedName={suggestedName}
        onDone={() => {
          setOpen(false);
          router.push(`/k/${slug}/tra-tien`);
        }}
      />
    </>
  );
}
