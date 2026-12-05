import { describe, expect, it } from "vitest";
import { hashToken, isValidToken } from "@/lib/device";

describe("token thiết bị", () => {
  it("chỉ nhận chuỗi base64url 43 ký tự (32 byte)", () => {
    expect(isValidToken("A".repeat(43))).toBe(true);
    expect(isValidToken("A".repeat(42))).toBe(false);
    expect(isValidToken("A".repeat(42) + "=")).toBe(false);
    expect(isValidToken(undefined)).toBe(false);
  });
  it("DB chỉ lưu sha256 32 byte, không chứa token gốc", () => {
    const token = "x".repeat(43);
    const hash = hashToken(token);
    expect(hash).toHaveLength(32);
    expect(hash.toString("hex")).not.toContain(Buffer.from(token).toString("hex"));
  });
});
