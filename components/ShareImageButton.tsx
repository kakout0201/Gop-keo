"use client";

import { useRef, useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
// Kiểu tệp quyết định trình duyệt có chia sẻ được không, nội dung thì không: thử bằng một PNG rỗng.
function canShareImages(): boolean {
  if (typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([], "a.png", { type: "image/png" })] });
}

// iPhone, iPad: link tải tệp trong Zalo mở ra "Không tìm thấy ứng dụng", còn ở Safari ảnh vào Tệp chứ không vào Ảnh nên app
// ngân hàng không thấy. Bảng chia sẻ có sẵn "Lưu hình ảnh", nên máy iOS chỉ dùng bảng này, không có nút tải.
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const useIsIos = () => useSyncExternalStore(noSubscribe, isIos, () => false);
export const useCanShareImages = () =>
  useSyncExternalStore(noSubscribe, canShareImages, () => false);

// "Gửi ảnh" bằng bảng chia sẻ của máy (Zalo, Messenger…). Máy không hỗ trợ thì không hiện nút, vẫn còn lưu / chạm giữ.
// Người dùng đóng bảng chia sẻ thì thôi; lỗi khác thì lưu ảnh như cũ (iOS không tải được: mời bấm lại).
export function ShareImageButton({
  getImage,
  fileName,
  className,
}: {
  getImage: () => Promise<Blob | null>;
  fileName: string;
  className: string;
}) {
  const supported = useCanShareImages();
  const ios = useIsIos();
  const [failed, setFailed] = useState(false);
  const busy = useRef(false); // chạm đúp: share() lần hai lỗi InvalidStateError sẽ tự tải ảnh
  if (!supported) return null;
  const share = async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    const image = await getImage().catch(() => null);
    try {
      if (!image) {
        setFailed(ios); // iOS chỉ có nút này: không vẽ được ảnh thì cũng phải báo
        return;
      }
      await navigator.share({ files: [new File([image], fileName, { type: "image/png" })] });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      if (ios) setFailed(true);
      else if (image) downloadImage(image, fileName);
    } finally {
      busy.current = false;
    }
  };
  return (
    <button type="button" onClick={share} className={className}>
      {failed ? "Chưa mở được, bấm lại" : ios ? "Lưu / Gửi ảnh" : "Gửi ảnh"}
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
