import { afterEach, describe, expect, it } from "vitest";
import { isAdminToken, newAdminToken, sameKey } from "@/lib/admin";
import { adminKey } from "@/lib/env";

const KEY = "k".repeat(43);
const NOW = Date.UTC(2026, 11, 25);
const DAY = 86_400_000;

describe("mã quản trị (AC-38.1)", () => {
  afterEach(() => {
    delete process.env.ADMIN_KEY;
  });

  it("chưa đặt hoặc ngắn hơn 32 ký tự thì coi như không có trang", () => {
    expect(adminKey()).toBeNull();
    process.env.ADMIN_KEY = "k".repeat(31);
    expect(adminKey()).toBeNull();
    process.env.ADMIN_KEY = ` ${KEY}\n`; // dán kèm dấu cách, xuống dòng
    expect(adminKey()).toBe(KEY);
  });

  it("so mã đúng từng ký tự, không lỗi khi khác độ dài", () => {
    expect(sameKey(KEY, KEY)).toBe(true);
    expect(sameKey(`${KEY}k`, KEY)).toBe(false);
    expect(sameKey("", KEY)).toBe(false);
  });

  it("phiên sống 30 ngày, không chứa mã, không sửa hạn được, đổi mã là mất hiệu lực", () => {
    const token = newAdminToken(KEY, NOW);
    expect(token).not.toContain(KEY);
    expect(isAdminToken(token, KEY, NOW + 30 * DAY - 1)).toBe(true);
    expect(isAdminToken(token, KEY, NOW + 30 * DAY)).toBe(false);
    expect(isAdminToken(token, "z".repeat(43), NOW)).toBe(false);
    const [exp, sig] = token.split(".");
    expect(isAdminToken(`${Number(exp) + DAY}.${sig}`, KEY, NOW)).toBe(false);
    for (const bad of [undefined, "", ".", exp, `${exp}.`, `NaN.${sig}`, `${token}.x`])
      expect(isAdminToken(bad, KEY, NOW)).toBe(false);
  });
});
