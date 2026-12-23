import { describe, expect, it } from "vitest";
import { ogText } from "@/lib/view/og-text";

describe("ogText", () => {
  it("giữ nguyên chữ Việt, chữ in hoa có dấu, dạng tổ hợp được gộp lại", () => {
    const s = "Đà Lạt 3N2Đ – ƯỠN ẸO, Nguyễn Thị Ỷ";
    expect(ogText(s, "x")).toBe(s);
    expect(ogText(s.normalize("NFD"), "x")).toBe(s);
  });
  it("bỏ emoji và chữ ngoài font (next/og sẽ gọi dịch vụ ngoài nếu còn); hết chữ thì dùng câu thay thế", () => {
    expect(ogText("🏖️ Vũng Tàu 🎉 海", "x")).toBe("Vũng Tàu");
    expect(ogText("👨‍👩‍👧 ✨ !!", "Kèo đi chơi")).toBe("Kèo đi chơi");
  });
});
