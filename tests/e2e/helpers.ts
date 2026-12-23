import { randomInt } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

// Mỗi "máy" trong test là một browser context với IP riêng (header x-real-ip, lib/ip.ts).
// Lý do: giới hạn tần suất theo IP (10 kèo/giờ, 30 máy/giờ — lib/rate-limit.ts). Mọi context dùng chung IP máy chạy test
// thì chạy lặp (--repeat-each) sẽ chạm giới hạn và ca tạo kèo đỏ ở bước chờ link. Ở máy (next start) header này đi thẳng
// vào app; trên Vercel nền tảng ghi đè header nên không có tác dụng — preview vẫn bị giới hạn thật, chạy ít lần thôi.
export function testIp(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

export function newDevice(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ extraHTTPHeaders: { "x-real-ip": testIp() } });
}

// Axe chỉ quét khi trang đã render xong: chờ một phần tử cụ thể của màn (ready) và hết khung xương "Đang tải kèo".
// Không dùng waitForTimeout/networkidle.
export async function expectNoSeriousA11y(page: Page, ready: Locator) {
  await expect(ready).toBeVisible();
  await expect(page.getByRole("status", { name: "Đang tải kèo" })).toHaveCount(0);
  const result = await new AxeBuilder({ page }).analyze();
  const serious = result.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

// Giả lập bảng chia sẻ của máy (Chromium không có): ghi lại tệp được gửi; cancel = người dùng đóng bảng.
export async function fakeShareSheet(page: Page, cancel: boolean) {
  await page.addInitScript((cancelled) => {
    const w = window as unknown as { shared: string[] };
    w.shared = [];
    Object.assign(Navigator.prototype, {
      canShare: (d?: ShareData) => !!d?.files?.length,
      share: async (d: ShareData) => {
        const f = d.files![0];
        w.shared.push(`${f.name}|${f.type}|${f.size > 1000}`);
        if (cancelled) throw new DOMException("Share canceled", "AbortError");
      },
    });
  }, cancel);
}
export const sharedFiles = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: string[] }).shared);
