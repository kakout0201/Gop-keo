// Chữ vẽ được bằng Nunito latin + vietnamese (assets/fonts). Ký tự khác (emoji, chữ Hán…) phải bỏ: gặp chữ thiếu,
// next/og tự gọi Google Fonts / CDN emoji kèm chính chữ đó, tức là gửi tên kèo ra ngoài.
const NOT_IN_FONT = /[^ -~\u00a0-\u00ffĂăĐđĨĩŨũƠơƯư\u1ea0-\u1ef9–—‘’“”…]/gu;

// Người dùng có thể tự gõ số tiền hay số TK vào tên kèo, tên mình; thẻ xem trước là công khai nên che đi.
// "2.610.000", "0000 1111 2222", dãy ≥ 6 số, "870k", "2,5 triệu", "5000đ", "2tr5", link. Không đụng "3N2Đ", "2026", "14/8".
const MONEY = [
  /(?:https?:\/\/|www\.)\S+|(?:[\w-]+\.)+[a-z]{2,}\/\S+/giu, // link
  /\d(?:[ .\u00a0/_-]?\d){8,}/gu, // số TK, số điện thoại viết kiểu nào cũng từ 9 chữ số
  /(?<!\d)\d{1,3}(?:[.,\u00a0 ]\d{3}(?!\d))+(?:\s?[₫đ])?/giu,
  /(?<!\d)\d{4}(?: \d{3,4}(?!\d))+/gu,
  /\d{6,}(?:\s?[₫đ])?/giu,
  /\d+(?:[.,]\d+)?\s?(?:k|tr|triệu|nghìn|ngàn|củ|vnd|vnđ|₫)(?![\p{L}\p{N}])/giu,
  /\d+\s?(?:tr|triệu|củ)\s?\d{1,3}(?![\p{L}\p{N}])/giu, // "2tr5"
  /\d{4,}\s?đ(?![\p{L}\p{N}])/giu,
];
export const maskMoney = (text: string) =>
  MONEY.reduce(
    (s, re) => s.replace(re, "…"),
    text.replace(/(\d)\ufe0f?\u20e3/gu, "$1"), // emoji phím số 1️⃣ → 1
  );

export function ogText(text: string, fallback: string): string {
  // Che lại sau khi bỏ emoji: "500😀k" lúc này mới thành "500k".
  const kept = maskMoney(
    text.normalize("NFC").replace(NOT_IN_FONT, "").replace(/\s+/g, " ").trim(),
  );
  return /[\p{L}\p{N}]/u.test(kept) ? kept : fallback;
}
