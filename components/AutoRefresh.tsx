"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Không realtime (kiến trúc D5): tải lại khi quay lại tab trình duyệt và mỗi 60 giây khi trang đang mở.
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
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
