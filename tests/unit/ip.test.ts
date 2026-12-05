import { describe, expect, it } from "vitest";
import { clientIp, ipKeyHash, normalizeIp } from "@/lib/ip";

const h = (init: Record<string, string>) => new Headers(init);

describe("clientIp (kiến trúc D8)", () => {
  it("ưu tiên x-real-ip, rồi phần đầu x-forwarded-for, không có thì 'local'", () => {
    expect(clientIp(h({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(clientIp(h({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(h({}))).toBe("local");
    expect(clientIp(h({ "x-real-ip": "  " }))).toBe("local");
  });
});

describe("normalizeIp", () => {
  it("IPv6 cùng /64 → cùng khóa; IPv4 trong IPv6 → IPv4", () => {
    expect(normalizeIp("2001:db8:1:2:aaaa::1")).toBe(normalizeIp("2001:db8:1:2:bbbb::9"));
    expect(normalizeIp("2001:DB8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(normalizeIp("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(normalizeIp("::1")).toBe("0:0:0:0::/64");
    expect(normalizeIp("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2::/64");
    expect(normalizeIp("::ffff:1.2.3.4")).toBe("1.2.3.4");
    expect(normalizeIp("1.2.3.4")).toBe("1.2.3.4");
  });
});

describe("ipKeyHash", () => {
  it("32 byte, cố định theo khóa, khác nhau giữa bucket và giữa secret", () => {
    const a = ipKeyHash("create_trip:ip", "1.2.3.4", "s".repeat(32));
    expect(a).toHaveLength(32);
    expect(a.equals(ipKeyHash("create_trip:ip", "1.2.3.4", "s".repeat(32)))).toBe(true);
    expect(a.equals(ipKeyHash("join_member:ip", "1.2.3.4", "s".repeat(32)))).toBe(false);
    expect(a.equals(ipKeyHash("create_trip:ip", "1.2.3.4", "t".repeat(32)))).toBe(false);
    expect(a.toString("hex")).not.toContain("1.2.3.4");
  });
});
