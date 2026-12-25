import { expect as baseExpect, test, type Page } from "@playwright/test";
import { clearVotes, expectNoSeriousA11y, newDevice, voteAndSave } from "./helpers";

// Gói "Hoàn thiện UX trước ra mắt" PR 1: đổi tên rồi chọn lại không mất gì, giá 0, nút khóa tới khi JS chạy.
const expect = baseExpect.configure({ timeout: 15_000 });

async function createTrip(page: Page, price?: string): Promise<string> {
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("radio", { name: "Đi trong ngày" }).check();
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: /^Ngày 21\// }).click();
  if (price !== undefined) {
    await page.getByRole("button", { name: "+ Thêm chỗ ở (không bắt buộc)" }).click();
    await page.getByLabel("Tên chỗ ở 1").fill("Homestay Biển Xanh");
    await page.getByLabel("Giá mỗi đêm chỗ ở 1").fill(price);
  }
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  return page.url().split("/k/")[1].split("/")[0];
}

async function changeAndPickAgain(page: Page, name: string) {
  const main = page.locator("main:visible");
  await main.getByRole("button", { name: "Không phải bạn?" }).click();
  // AC-04.10: bảng chọn tên mở luôn; đóng lại thì vẫn là chưa chọn tên.
  const opened = main.getByRole("dialog", { name: "Bạn là ai trong nhóm?" });
  await expectNoSeriousA11y(page, opened);
  await page.keyboard.press("Escape");
  await expect(opened).toHaveCount(0);
  await expect(main.getByText("Bạn chưa chọn tên")).toBeVisible();
  const pick = main.getByRole("button", { name: "Chọn tên của bạn" });
  await expectNoSeriousA11y(page, pick);
  return async () => {
    await pick.click();
    const sheet = page.getByRole("dialog", { name: "Bạn là ai trong nhóm?" });
    await expect(sheet.getByText("Chạm tên mình trong nhóm.")).toBeVisible();
    await sheet.getByRole("button", { name }).click();
    await expect(sheet).toHaveCount(0);
  };
}

test.describe("@identity đổi tên rồi chọn lại", () => {
  test("S3: người tạo chọn lại tên → phiếu cũ còn nguyên, 'Chốt kèo' hiện lại, không cần F5; S6: 'Mở lại vote' hiện lại", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const page = await (await newDevice(browser)).newPage();
    const main = page.locator("main:visible");
    const slug = await createTrip(page);
    await clearVotes(page, slug);
    const [first, second] = [main.getByRole("checkbox").first(), main.getByRole("checkbox").nth(1)];
    await voteAndSave(page, () => first.click());

    let pickAgain = await changeAndPickAgain(page, "Hùng");
    await expect(main.getByRole("link", { name: "Chốt kèo" })).toHaveCount(0);
    await expect(first).toHaveAttribute("aria-checked", "false");
    await pickAgain();
    await expect(first).toHaveAttribute("aria-checked", "true");
    await expect(second).toHaveAttribute("aria-checked", "false");
    await expect(main.getByRole("link", { name: "Chốt kèo" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Sửa kèo" })).toBeVisible();
    await page.reload(); // server cũng vậy: không thêm, không bỏ phiếu nào
    await expect(first).toHaveAttribute("aria-checked", "true");
    await expect(second).toHaveAttribute("aria-checked", "false");

    // Vừa chốt, chưa có khoản chi nào.
    await main.getByRole("link", { name: "Chốt kèo" }).click();
    await main.getByRole("button", { name: "Chốt kèo" }).click();
    const reopen = main.getByRole("button", { name: "Chọn lại ngày đi" });
    await expect(reopen).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/k/${slug}$`));
    pickAgain = await changeAndPickAgain(page, "Hùng");
    await expect(main.getByText("Chưa có khoản chi nào")).toBeVisible();
    await expect(reopen).toHaveCount(0);
    await pickAgain();
    await expect(reopen).toBeVisible();
    await expect(main.getByText("Bạn chưa chọn tên")).toHaveCount(0);
  });

  test("AC-01.7: giá để '000' là chưa có giá, không hiện '0 ₫/đêm'", async ({ browser }) => {
    const page = await (await newDevice(browser)).newPage();
    const slug = await createTrip(page, "000");
    await page.goto(`/k/${slug}`);
    await expect(page.getByRole("checkbox", { name: /Homestay Biển Xanh/ })).toBeVisible();
    await expect(page.getByText(/₫\/đêm/)).toHaveCount(0);
  });

  test("AC-01.8: nút 'Tạo kèo' khóa khi JS chưa chạy", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/tao");
    // Không có JS thì nội dung stream nằm trong khối ẩn, nên tìm theo thẻ chứ không theo role.
    await expect(page.locator("button[type=submit]")).toBeDisabled();
    await context.close();
  });
});
