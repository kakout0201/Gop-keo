import "server-only";
import QRCode from "qrcode";

// Ảnh PNG (data URL) của mã VietQR, dựng ở server (kiến trúc D6: không gọi dịch vụ ngoài). Là <img> nên
// chạm giữ để lưu được trong trình duyệt Zalo (AC-13.3).
export function qrPngDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, { errorCorrectionLevel: "M", margin: 2, width: 480 });
}
