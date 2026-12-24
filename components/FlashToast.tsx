"use client";

import { useEffect, useState } from "react";
import { Toast } from "@/components/Toast";

// Toast sau khi chuyển màn (S7 lưu xong → S8, PRD R10): màn trước ghi câu vào sessionStorage, màn sau đọc một lần.
const KEY = "gk_flash_toast";

export function setFlashToast(message: string) {
  try {
    window.sessionStorage.setItem(KEY, message);
  } catch {
    // Trình duyệt chặn sessionStorage: bỏ qua toast, không ảnh hưởng việc lưu.
  }
}

function takeFlash(): string | null {
  try {
    const message = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return message;
  } catch {
    return null;
  }
}

export function FlashToast() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    // Đọc mỗi lần trang HIỆN, không chỉ lần dựng đầu: Next giữ trang cũ (ẩn) cùng state rồi cho hiện lại.
    // Chờ khung hình kế để trang đã cuộn về đầu, Toast đo đúng chỗ tiêu đề.
    const frame = window.requestAnimationFrame(() => setMessage(takeFlash()));
    return () => {
      window.cancelAnimationFrame(frame);
      setMessage(null);
    };
  }, []);
  return <Toast message={message} onDone={() => setMessage(null)} />;
}
