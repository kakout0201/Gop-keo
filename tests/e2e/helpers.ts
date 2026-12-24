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
function testIp(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

export function newDevice(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ extraHTTPHeaders: { "x-real-ip": testIp() } });
}

// Chốt kèo bằng máy người tạo: khoản chi đầu tiên chỉ ghi được sau bước này (R2).
export async function closeTrip(page: Page, slug: string) {
  await page.goto(`/k/${slug}/chot`);
  await page.getByRole("button", { name: "Chốt kèo" }).click();
  await expect(page.getByText("Chốt kèo rồi! Cả nhóm mở link là thấy.")).toBeVisible();
}

// Chạm vote gộp trong 250ms rồi mới gửi (AC-04.12): chờ Server Action lưu xong rồi mới đi tiếp.
export async function voteAndSave(page: Page, tap: () => Promise<unknown>) {
  const saved = page.waitForResponse((r) => r.request().method() === "POST");
  await tap();
  expect((await saved).ok()).toBe(true);
}

// Người tạo được tính là đã chọn mọi ngày mình đưa ra (R2): bỏ hết để thử chạm từ đầu.
export async function clearVotes(page: Page, slug: string) {
  await page.goto(`/k/${slug}`);
  const on = page.locator("main:visible").getByRole("checkbox", { checked: true });
  await expect(on.first()).toBeEnabled();
  for (let left = await on.count(); left > 0; left -= 1) {
    await voteAndSave(page, () => on.first().click());
    await expect(on).toHaveCount(left - 1);
  }
}

// Axe chỉ quét khi trang đã render xong: chờ một phần tử cụ thể của màn (ready) và hết khung xương "Đang tải kèo".
// Không dùng waitForTimeout/networkidle.
export async function expectNoSeriousA11y(page: Page, ready: Locator) {
  await expect(ready).toBeVisible();
  await expect(page.getByRole("status", { name: "Đang tải kèo" })).toHaveCount(0);
  await expect(page).toHaveTitle(/./); // Next gửi <title> sau phần khung
  const result = await new AxeBuilder({ page }).analyze();
  const serious = result.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

// Nhãn ngắn cạnh nội dung dài không được gãy giữa chữ (body có overflow-wrap: anywhere).
export async function expectOneLine(label: Locator) {
  await expect(label).toBeVisible();
  const tops = await label.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].map((r) => Math.round(r.top));
  });
  expect(new Set(tops).size, `số dòng của "${await label.innerText()}"`).toBe(1);
}

// Giả lập bảng chia sẻ của máy (Chromium không có): ghi lại tệp được gửi; rồi ném lỗi errorName
// (AbortError = người dùng đóng bảng).
export async function fakeShareSheet(page: Page, errorName: string) {
  await page.addInitScript((name) => {
    const w = window as unknown as { shared: string[] };
    w.shared = [];
    Object.assign(Navigator.prototype, {
      canShare: (d?: ShareData) => !!d?.files?.length,
      share: async (d: ShareData) => {
        const f = d.files![0];
        w.shared.push(`${f.name}|${f.type}|${f.size > 1000}`);
        throw new DOMException("fake", name);
      },
    });
  }, errorName);
}
export const sharedFiles = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: string[] }).shared);
