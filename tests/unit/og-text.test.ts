import { describe, expect, it } from "vitest";
import { maskMoney, ogText } from "@/lib/view/og-text";

describe("maskMoney", () => {
  it("che số tiền và số TK người dùng tự gõ", () => {
    for (const s of [
      "2.610.000 ₫",
      "870k",
      "2,5 triệu",
      "5 tr",
      "5000đ",
      "870000",
      "0000 1111 2222",
      "000011112222",
      "870.000đ",
      "2tr5",
      "0000.1111.2222",
      "0000-1111-2222",
      "0000 111 222",
      "0000/111/222",
      "0000_111_222",
      "0️⃣0️⃣0️⃣0️⃣1️⃣1️⃣1️⃣2️⃣2️⃣2️⃣",
      "000 11 22 33 44",
      "https://zalo.me/g/abc",
      "gopkeo.vercel.app/k/abc",
    ])
      expect(maskMoney(`Homestay ${s} Hùng`), s).toBe("Homestay … Hùng");
  });
  it("giữ tên kèo thường", () => {
    for (const s of [
      "Vũng Tàu 2N1Đ",
      "Đà Lạt 3N2Đ hè 2026",
      "Sinh nhật 14/8",
      "Hội 12A3 họp lớp",
      "20 trai tráng",
      "Tết 14.8.2026",
      "Đà Lạt 14/12 - 15/12/2026",
      "Hội 2k3 đi biển",
      "Hà Nội 24-12-2026",
    ])
      expect(maskMoney(s)).toBe(s);
  });
});

describe("ogText", () => {
  it("giữ nguyên chữ Việt, chữ in hoa có dấu, dạng tổ hợp được gộp lại", () => {
    const s = "Đà Lạt 3N2Đ – ƯỠN ẸO, Nguyễn Thị Ỷ";
    expect(ogText(s, "x")).toBe(s);
    expect(ogText(s.normalize("NFD"), "x")).toBe(s);
  });
  it("bỏ emoji và chữ ngoài font (next/og sẽ gọi dịch vụ ngoài nếu còn); hết chữ thì dùng câu thay thế", () => {
    expect(ogText("🏖️ Vũng Tàu 🎉 海", "x")).toBe("Vũng Tàu");
    expect(ogText("👨‍👩‍👧 ✨ !!", "Kèo đi chơi")).toBe("Kèo đi chơi");
    expect(ogText("Đà Lạt 500😀k", "x")).toBe("Đà Lạt …");
  });
});
