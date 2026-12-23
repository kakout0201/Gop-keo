// Chữ vẽ được bằng Nunito latin + vietnamese (assets/fonts). Ký tự khác (emoji, chữ Hán…) phải bỏ: gặp chữ thiếu,
// next/og tự gọi Google Fonts / CDN emoji kèm chính chữ đó, tức là gửi tên kèo ra ngoài.
const NOT_IN_FONT = /[^ -~\u00a0-\u00ffĂăĐđĨĩŨũƠơƯư\u1ea0-\u1ef9–—‘’“”…]/gu;

export function ogText(text: string, fallback: string): string {
  const kept = text.normalize("NFC").replace(NOT_IN_FONT, "").replace(/\s+/g, " ").trim();
  return /[\p{L}\p{N}]/u.test(kept) ? kept : fallback;
}
