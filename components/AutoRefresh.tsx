"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Không realtime (kiến trúc D5): tải lại khi quay lại tab trình duyệt và mỗi 60 giây khi trang đang mở.
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refreshIfVisible = async () => {
      if (document.visibilityState !== "visible") return;
      // Mất mạng mà refresh thì Next tải lại cả trang: mất chữ đang gõ. Hỏi thử một tệp tĩnh trước, vì có sóng mà không ra
      // mạng thì navigator.onLine vẫn là true.
      const online = await fetch("/favicon.ico", { method: "HEAD", cache: "no-store" }).catch(
        () => null,
      );
      if (online) router.refresh();
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    const timer = window.setInterval(refreshIfVisible, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.clearInterval(timer);
    };
  }, [router]);
  return null;
}
