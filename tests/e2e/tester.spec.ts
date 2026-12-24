import { expect as baseExpect, test, type Page } from "@playwright/test";
import {
  expectNoSeriousA11y,
  expectOneLine,
  fakeShareSheet,
  newDevice,
  sharedFiles,
} from "./helpers";

// Vòng "người dùng khó tính" (2026-12-24): thao tác sai có chủ ý và lỗi gặp trên iPhone trong Zalo.
const expect = baseExpect.configure({ timeout: 15_000 });

// Chromium không phải iPhone: chỉ đổi thứ app dùng để nhận ra máy iOS.
const pretendIphone = (page: Page) =>
  page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "userAgent", {
      get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Zalo",
    }),
  );

test("@tester gõ sai, bấm dồn, iPhone trong Zalo, lần đầu có nợ, hoạt động dài", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const page = await (await newDevice(browser)).newPage();
  const main = page.locator("main:visible");
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Đà Lạt 3N2Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: "+ Thêm chỗ ở (không bắt buộc)" }).click();

  // AC-01.9: "2800k" là 2.800.000, không phải 2.800; chỗ có link mà thiếu tên thì báo, không âm thầm bỏ.
  const price = page.getByLabel("Giá mỗi đêm chỗ ở 1");
  await price.fill("2800k");
  await page.getByLabel("Link chỗ ở 1").fill("https://example.com/a");
  await expect(price).toHaveValue("2.800.000");
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await expect(page.getByText("Có chỗ ở đã nhập giá hoặc link mà chưa có tên")).toBeVisible();
  await page.getByLabel("Tên chỗ ở 1").fill("Homestay A");
  await price.fill("rẻ lắm");
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await expect(page.getByText(/Giá mỗi đêm chưa đúng/)).toBeVisible();
  await price.fill("2tr8");
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const url = page.url().replace(/\/chia-se$/, "");

  const mai = await (await newDevice(browser)).newPage();
  await mai.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await pretendIphone(mai);
  await fakeShareSheet(mai, "NotAllowedError");
  await mai.goto(url);
  await mai.getByRole("checkbox").first().click();
  await mai.getByLabel("Tên của bạn").fill("Mai");
  await mai.getByRole("button", { name: "Vào kèo" }).click();
  await expect(mai.getByText(/Bạn là\s*Mai/)).toBeVisible();

  // AC-06.4: chốt xong vẫn mở được link chỗ ở.
  await page.goto(`${url}/chot`);
  await page.getByRole("button", { name: "Chốt kèo" }).click();
  await expect(main.getByText(/Homestay A · 2\.800\.000\s₫\/đêm/)).toBeVisible();
  await expect(main.getByRole("link", { name: "Xem chỗ ở (example.com)" })).toHaveAttribute(
    "href",
    "https://example.com/a",
  );

  // AC-09.11, AC-09.12: gõ tắt "150k"; bấm Lưu dồn dập chỉ ghi một khoản.
  const add = async (amount: string, title: string) => {
    await page.goto(`${url}/chi-tieu/them`);
    const box = main.getByRole("textbox", { name: "Số tiền" });
    await box.fill(amount);
    await main.getByLabel("Cho việc gì").fill(title);
    await main.getByRole("button", { name: "Lưu khoản chi" }).evaluate((b: HTMLElement) => {
      b.click();
      b.click();
      b.click();
    });
    await page.waitForURL(/\/chi-tieu$/);
  };
  await add("300k", "Bia");
  await expect(main.getByText(/Chi tiêu · 1 khoản · 300\.000\s₫/)).toBeVisible();

  // AC-09.11: xóa lùi trong "1.5k" không được thành 15; ô "Số riêng" cũng hiểu "100k", không lưu thành 100 ₫.
  await page.goto(`${url}/chi-tieu/them`);
  const amountBox = main.getByRole("textbox", { name: "Số tiền" });
  await amountBox.pressSequentially("1.5k");
  await amountBox.press("Backspace");
  await expect(amountBox).toHaveValue("1.5");
  await amountBox.pressSequentially("tr");
  await main.getByRole("radio", { name: "Chia không đều" }).check();
  await expect(amountBox).toHaveValue("1.500.000");
  const fixedBox = main.getByRole("textbox", { name: "Phần của Mai" });
  await fixedBox.pressSequentially("100k");
  await fixedBox.blur();
  await expect(fixedBox).toHaveValue("100.000");
  await expect(main.getByText(/Mai trả 100\.000\s₫\./)).toBeVisible();

  // AC-11.10: lần đầu có nợ thì chỉ nói số cần trả, không có "trước … 0 ₫".
  const maiMain = mai.locator("main:visible");
  await mai.goto(`${url}/chi-tieu`);
  const banner = maiMain.getByRole("region", { name: "Thay đổi chi tiêu" });
  await expect(banner.getByText("Bạn cần trả")).toBeVisible();
  await expect(banner.getByText("150.000 ₫", { exact: true })).toBeVisible();
  await expect(banner.getByText("Trước thay đổi này")).toHaveCount(0);

  // AC-28.3: iPhone không có nút tải (Zalo báo "Không tìm thấy ứng dụng"), chỉ có bảng chia sẻ; lỗi thì mời bấm lại.
  let downloads = 0;
  mai.on("download", () => downloads++);
  await maiMain.getByRole("button", { name: "Ảnh tổng kết" }).click();
  const sheet = maiMain.getByRole("dialog", { name: "Ảnh tổng kết" });
  await expect(sheet.getByRole("img")).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Lưu ảnh" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Lưu / Gửi ảnh" }).click();
  await expect.poll(() => sharedFiles(mai)).toEqual(["gopkeo-tong-ket.png|image/png|true"]);
  await expect(sheet.getByRole("button", { name: "Chưa mở được, bấm lại" })).toBeVisible();

  // AC-12.9: người nhận chưa có tài khoản → copy tin nhắc có link mở đúng màn nhập.
  await mai.goto(`${url}/tra-tien`);
  await maiMain.getByRole("button", { name: "Nhắc Hùng nhập tài khoản" }).click();
  await expect(maiMain.getByRole("button", { name: "✓ Đã copy, dán vào Zalo" })).toBeVisible();
  expect(await mai.evaluate(() => navigator.clipboard.readText())).toContain(
    `${url}/tra-tien/tai-khoan`,
  );

  // Có tài khoản: S10 trên iPhone cũng chỉ một nút ảnh, bước 1 chỉ đúng chỗ bấm.
  await page.goto(`${url}/tra-tien/tai-khoan`);
  await main.getByRole("radio", { name: "MB Bank" }).click();
  await main.getByLabel("Số tài khoản").fill("000011112222");
  await main.getByLabel(/Tên chủ tài khoản/).fill("NGUYEN VAN HUNG");
  await main.getByRole("button", { name: "Lưu tài khoản" }).click();
  await page.waitForURL(/\/tra-tien$/);
  await mai.goto(`${url}/tra-tien`);
  const save = maiMain.getByRole("button", { name: "Lưu / Gửi ảnh" });
  await expectOneLine(save);
  await expect(maiMain.getByRole("button", { name: "Lưu ảnh QR" })).toHaveCount(0);
  await expect(maiMain.getByText(/→ Lưu hình ảnh/)).toBeVisible();
  await expectNoSeriousA11y(mai, save);
  expect(downloads).toBe(0);

  // AC-10.4: hoạt động gom theo ngày, mở sẵn 5 dòng, phần cũ bấm mới hiện.
  await add("50k", "Nước");
  const activity = main.getByRole("region", { name: "Hoạt động" });
  await expect(activity.getByRole("heading", { name: "Hôm nay" })).toHaveCount(1);
  await expect(activity.getByText("Hùng tạo kèo")).toBeHidden();
  await expect(activity.getByRole("listitem")).toHaveCount(5);
  await activity.getByText(/^Xem \d+ hoạt động trước đó$/).click();
  await expect(activity.getByText("Hùng tạo kèo")).toBeVisible();
  await expectNoSeriousA11y(page, activity.getByText("Thu gọn"));
});
