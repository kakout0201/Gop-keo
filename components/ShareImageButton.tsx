"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
// Kiểu tệp quyết định trình duyệt có chia sẻ được không, nội dung thì không: thử bằng một PNG rỗng.
function canShareImages(): boolean {
  if (typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([], "a.png", { type: "image/png" })] });
}

// "Gửi ảnh" bằng bảng chia sẻ của máy (Zalo, Messenger…). Máy không hỗ trợ thì không hiện nút, vẫn còn lưu / chạm giữ.
// Người dùng đóng bảng chia sẻ thì thôi; lỗi khác thì lưu ảnh như cũ. Không bao giờ báo lỗi.
export function ShareImageButton({
  getImage,
  fileName,
  className,
}: {
  getImage: () => Promise<Blob | null>;
  fileName: string;
  className: string;
}) {
  const supported = useSyncExternalStore(noSubscribe, canShareImages, () => false);
  if (!supported) return null;
  const share = async () => {
    const image = await getImage().catch(() => null);
    if (!image) return;
    try {
      await navigator.share({ files: [new File([image], fileName, { type: "image/png" })] });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) downloadImage(image, fileName);
    }
  };
  return (
    <button type="button" onClick={share} className={className}>
      Gửi ảnh
    </button>
  );
}

export function downloadImage(image: Blob, fileName: string) {
  const url = URL.createObjectURL(image);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
