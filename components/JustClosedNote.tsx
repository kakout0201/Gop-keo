"use client";

import { useEffect, useState } from "react";

// Báo ngay sau khi chốt (P08). Nằm trong trang, không phải toast: toast che đúng ngày vừa chốt.
export function JustClosedNote({ slug, justClosed }: { slug: string; justClosed: boolean }) {
  const [shown, setShown] = useState(justClosed);
  // Bỏ "?da-chot=1" khỏi địa chỉ để tải lại hay chia sẻ link không báo lại. Không dùng router: nó dựng lại trang, mất dòng này.
  useEffect(() => {
    if (justClosed) window.history.replaceState(null, "", `/k/${slug}`);
  }, [justClosed, slug]);
  // Rời trang thì thôi báo: Next giữ trang cũ cùng state, bấm Back về lại thấy.
  useEffect(() => () => setShown(false), []);
  return shown ? (
    <p role="status" className="rounded-card bg-text px-4 py-3 font-bold text-on-primary">
      ✓ Chốt kèo rồi! Cả nhóm mở link là thấy.
    </p>
  ) : null;
}
