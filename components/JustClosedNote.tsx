"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Báo ngay sau khi chốt (P08). Nằm trong trang, không phải toast: toast che đúng ngày vừa chốt.
export function JustClosedNote({ slug, justClosed }: { slug: string; justClosed: boolean }) {
  const [shown, setShown] = useState(justClosed);
  // Bỏ "?da-chot=1" khỏi địa chỉ để tải lại hay chia sẻ link không báo lại. Không dùng router: nó dựng lại trang, mất dòng này.
  useEffect(() => {
    if (justClosed) window.history.replaceState(null, "", `/k/${slug}`);
  }, [justClosed, slug]);
  // Rời trang thì thôi báo: Next giữ trang cũ cùng state, bấm Back về lại thấy.
  // Không dùng cleanup của effect: React Strict Mode (next dev) chạy nó ngay lúc mới vào trang.
  const pathname = usePathname();
  if (shown && pathname !== `/k/${slug}`) setShown(false);
  return shown ? (
    <p role="status" className="rounded-card bg-text px-4 py-3 font-bold text-on-primary">
      ✓ Chốt kèo rồi! Cả nhóm mở link là thấy.
    </p>
  ) : null;
}
