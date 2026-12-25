import { expect, test } from "@playwright/test";
import { E2E_ADMIN_KEY } from "../local-supabase";
import { expectNoSeriousA11y, newDevice } from "./helpers";

test("@admin AC-38: sai mã thấy trang 404, đúng mã thấy số liệu, máy khác không thấy", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const page = await (await newDevice(browser)).newPage();
  const main = page.locator("main:visible");
  // Tạo một kèo để chắc chắn có dòng.
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Sa Pa quản lý");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const slug = page.url().split("/k/")[1].split("/")[0];

  await page.goto("/quan-ly");
  const key = main.getByLabel("Mã quản trị");
  await expect(main.getByText("Sa Pa quản lý")).toHaveCount(0);
  await expectNoSeriousA11y(page, key);
  await key.fill("sai-ma");
  await main.getByRole("button", { name: "Mở" }).click();
  await expect(main.getByRole("heading", { name: "Không tìm thấy kèo này" })).toBeVisible();

  await page.goto("/quan-ly");
  await key.fill(E2E_ADMIN_KEY);
  await main.getByRole("button", { name: "Mở" }).click();
  await expect(main.getByRole("heading", { name: "Quản lý Góp Kèo" })).toBeVisible();
  const row = main.getByRole("listitem").filter({ hasText: "Sa Pa quản lý" }).first();
  await row.locator("summary").click();
  await expect(row.getByText("Hùng · 1 máy")).toBeVisible();
  await expectNoSeriousA11y(page, row);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(await page.content()).not.toContain(slug);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await page.reload(); // máy được nhớ
  await expect(main.getByRole("heading", { name: "Quản lý Góp Kèo" })).toBeVisible();

  const other = await (await newDevice(browser)).newPage();
  await other.goto("/quan-ly");
  await expect(other.getByLabel("Mã quản trị")).toBeVisible();
  expect(await other.content()).not.toContain("Sa Pa quản lý");
});
