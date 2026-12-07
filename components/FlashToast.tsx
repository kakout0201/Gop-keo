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

function readFlash(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function FlashToast() {
  const [message, setMessage] = useState<string | null>(readFlash);
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      // như trên
    }
  }, []);
  return <Toast message={message} onDone={() => setMessage(null)} />;
}
