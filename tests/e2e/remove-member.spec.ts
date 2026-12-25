import { expect, test, type Locator, type Page } from "@playwright/test";
import { clearVotes, closeTrip, expectNoSeriousA11y, newDevice } from "./helpers";

// US-37 xóa tên bấm nhầm hoặc người không đi nữa.
const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
const join = async (page: Page, slug: string, name: string) => {
  await page.goto(`/k/${slug}`);
  await page.locator("main:visible").getByRole("button", { name: "Chọn tên của bạn" }).click();
  await page.getByLabel("Tên của bạn").fill(name);
  await page.getByRole("button", { name: "Vào kèo" }).click();
  await expect(page.locator("main:visible").getByRole("button", { name: "Sửa tên" })).toBeVisible();
};

test("@remove AC-37: người tạo xóa tên bấm nhầm ở S3, S6; dính khoản chi thì chỉ cách làm; tự xóa tên mình", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const hung = await (await newDevice(browser)).newPage();
  const main = hung.locator("main:visible");
  await hung.goto("/tao");
  await hung.getByLabel("Tên chuyến đi").fill("Vũng Tàu");
  await hung.getByLabel("Tên của bạn").fill("Hùng");
  await hung.getByRole("button", { name: "Tháng sau" }).click();
  await hung.getByRole("button", { name: /^Ngày 14\// }).click();
  await hung.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await hung.waitForURL(/\/chia-se$/);
  const slug = hung.url().match(/\/k\/([^/]+)/)![1];
  await clearVotes(hung, slug);
  // Một mình thì chưa có ai để xóa.
  await expect(main.getByRole("link", { name: "Sửa kèo" })).toBeVisible();
  await expect(main.getByRole("button", { name: "Xóa tên khỏi kèo" })).toHaveCount(0);

  const longName = "Bấm Nhầm Tên Dài Ơi Là Dài Quá"; // 30 ký tự
  const nham = await (await newDevice(browser)).newPage();
  await join(nham, slug, longName);
  const linh = await (await newDevice(browser)).newPage();
  await join(linh, slug, "Linh");
  await expect(linh.getByRole("button", { name: "Xóa tên khỏi kèo" })).toHaveCount(0); // chỉ người tạo

  // S3: chọn tên trong bảng, hỏi lại, xóa.
  const removeFrom = async (name: string): Promise<Locator> => {
    await main.getByRole("button", { name: "Xóa tên khỏi kèo" }).click();
    const list = hung.getByRole("dialog", { name: "Xóa tên ai khỏi kèo?" });
    await expect(list.getByRole("button", { name: "Hùng" })).toHaveCount(0);
    await expectNoSeriousA11y(hung, list);
    await noOverflow(hung);
    await list.getByRole("button", { name }).dblclick(); // cú thứ hai không được xóa luôn
    return hung.getByRole("dialog", { name: `Xóa tên ${name} khỏi kèo?` });
  };
  await hung.goto(`/k/${slug}`);
  let ask = await removeFrom(longName);
  await expect(ask).toContainText(`Các ngày và chỗ ở ${longName} đã chọn cũng bị xóa`);
  await expectNoSeriousA11y(hung, ask);
  await noOverflow(hung);
  await ask.getByRole("button", { name: "Thôi" }).click();
  await expect(ask).toHaveCount(0);
  ask = await removeFrom(longName);
  await ask.getByRole("button", { name: "Xóa tên" }).click();
  await expect(hung.getByText(`Đã xóa tên ${longName} khỏi kèo.`)).toBeVisible();
  await noOverflow(hung);
  await main.getByText("Xem hoạt động của kèo").click();
  await expect(main.getByText(`Hùng xóa tên ${longName} khỏi kèo`)).toBeVisible();
  await nham.goto(`/k/${slug}`);
  await expect(nham.getByText("Bạn chưa chọn tên")).toBeVisible();

  // S6: Linh đang được chia tiền → chỉ cách làm, không xóa.
  await closeTrip(hung, slug);
  await hung.goto(`/k/${slug}/chi-tieu/them`);
  await hung.getByLabel("Số tiền").fill("100000");
  await hung.getByLabel("Cho việc gì").fill("Taxi");
  await hung.getByRole("button", { name: "Lưu khoản chi" }).click();
  await hung.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
  await hung.goto(`/k/${slug}`);
  ask = await removeFrom("Linh");
  await ask.getByRole("button", { name: "Xóa tên" }).click();
  await expect(ask.getByRole("alert")).toHaveText(
    "Cần bỏ Linh khỏi các khoản chi trước khi xóa khỏi kèo.",
  );
  await ask.getByRole("button", { name: "Thôi" }).click(); // bấm ngay lúc trang còn đang tải lại
  await expect(ask).toHaveCount(0);

  // Bỏ Linh khỏi khoản chi, rồi Linh tự xóa tên mình trong bảng "Sửa tên".
  await main
    .getByRole("link", { name: /^Chi tiêu/ })
    .first()
    .click();
  await main.getByRole("link", { name: "Sửa khoản Taxi" }).click();
  await main.getByRole("checkbox", { name: "Linh" }).click();
  await main.getByRole("button", { name: "Lưu khoản chi" }).click();
  await hung.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
  await linh.goto(`/k/${slug}`);
  await linh.getByRole("button", { name: "Sửa tên" }).click();
  await linh.getByRole("button", { name: "Không đi nữa? Xóa tên này khỏi kèo" }).click();
  const self = linh.getByRole("dialog", { name: "Xóa tên Linh khỏi kèo?" });
  await expectNoSeriousA11y(linh, self);
  await noOverflow(linh);
  await self.getByRole("button", { name: "Xóa tên" }).click();
  await expect(linh.getByRole("dialog", { name: "Bạn là ai trong nhóm?" })).toBeVisible();
  await linh.keyboard.press("Escape");
  await expect(linh.getByText("Bạn chưa chọn tên")).toBeVisible();
  await expect(linh.getByText("Hùng rủ · 1 người")).toBeVisible();

  // Người tạo không tự xóa được; lịch sử khoản chi vẫn ghi tên Linh.
  await hung.goto(`/k/${slug}`);
  await main.getByRole("button", { name: "Sửa tên" }).click();
  await expect(hung.getByRole("button", { name: /Xóa tên này/ })).toHaveCount(0);
  await hung.keyboard.press("Escape");
  await main
    .getByRole("link", { name: /^Chi tiêu/ })
    .first()
    .click();
  await main.getByRole("link", { name: "Sửa khoản Taxi" }).click();
  await expect(main.getByText(/Chia cho: .*Linh.* → Hùng/)).toBeVisible();

  // Form khoản chi còn mở lúc xóa tên: Next trả lại form cũ, tên đó tự rời phần chia, lưu được.
  const nam = await (await newDevice(browser)).newPage();
  await join(nam, slug, "Nam");
  const tab = (name: RegExp) =>
    hung.getByRole("navigation", { name: "Trang kèo" }).getByRole("link", { name }).click();
  await hung.goto(`/k/${slug}/chi-tieu`);
  await main.getByRole("link", { name: /Thêm khoản chi/ }).click();
  await main.getByLabel("Số tiền").fill("90000");
  await main.getByLabel("Cho việc gì").fill("Nước");
  await expect(main.getByRole("checkbox", { name: "Nam" })).toBeChecked();
  await hung.goBack();
  await tab(/^Kèo/);
  ask = await removeFrom("Nam");
  await ask.getByRole("button", { name: "Xóa tên" }).click();
  await expect(hung.getByText("Đã xóa tên Nam khỏi kèo.")).toBeVisible();
  await tab(/^Chi tiêu/);
  await expect(main.getByRole("region", { name: "Các khoản chi" })).toBeVisible(); // S6 cũng có nút "Thêm khoản chi"
  await main.getByRole("link", { name: /Thêm khoản chi/ }).click();
  await expect(main.getByLabel("Số tiền")).toHaveValue("90.000");
  await expect(main.getByRole("checkbox", { name: "Nam" })).toHaveCount(0);
  await main.getByRole("button", { name: "Lưu khoản chi" }).click();
  await expect(hung.getByText(/Đã lưu khoản Nước/)).toBeVisible();
});
