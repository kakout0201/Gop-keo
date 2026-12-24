import { expect as baseExpect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11y, newDevice } from "./helpers";

// v1.2 PR 1: phân loại khoản chi (AC-09.10, AC-11.9) và ghim ghi chú, album ảnh ở S6 (US-29).
const expect = baseExpect.configure({ timeout: 15_000 });

async function closedTrip(page: Page): Promise<string> {
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const slug = page.url().split("/k/")[1].split("/")[0];
  await page.goto(`/k/${slug}/chot`);
  await page.getByRole("button", { name: "Chốt kèo" }).click();
  await page.waitForURL(new RegExp(`/k/${slug}(?:[?].*)?$`));
  return slug;
}
const noOverflow = async (page: Page) =>
  expect(
    await page.evaluate(
      (w) => document.documentElement.scrollWidth <= w,
      page.viewportSize()!.width,
    ),
  ).toBe(true);

test.describe("@pin phân loại và ghim", () => {
  test("AC-29: thêm, sửa, xóa ghi chú và link ảnh ở S6; người chưa chọn tên chỉ xem", async ({
    browser,
  }) => {
    const page = await (await newDevice(browser)).newPage();
    const main = page.locator("main:visible");
    test.setTimeout(90_000);
    const slug = await closedTrip(page);
    const card = main.getByRole("region", { name: "Kèo đã chốt" });
    const sheet = main.getByRole("dialog", { name: "Ghi chú và ảnh của kèo" });

    await card.getByRole("button", { name: "+ Ghi chú / Link ảnh" }).click();
    await expectNoSeriousA11y(page, sheet.getByRole("button", { name: "Lưu" }));
    // Chuỗi dài không khoảng trắng: thẻ không được tràn ngang.
    await sheet.getByLabel("Ghi chú").fill(`6h tập trung 🚌\n${"M".repeat(120)}`);
    await sheet.getByLabel("Link album ảnh").fill("photos.app.goo.gl/abc");
    await sheet.getByRole("button", { name: "Lưu" }).click();
    await expect(sheet.getByText("Link ảnh cần bắt đầu bằng https://")).toBeVisible();
    await sheet.getByLabel("Link album ảnh").fill("https://photos.app.goo.gl/abc");
    await sheet.getByRole("button", { name: "Lưu" }).click();
    await expect(sheet).toHaveCount(0);

    const note = card.getByText("6h tập trung 🚌");
    await expect(note).toBeVisible();
    await expect(card.getByText("Hùng ghim", { exact: true })).toBeVisible(); // AC-29.5
    expect(await note.evaluate((el: HTMLElement) => el.innerText.split("\n").length)).toBe(2);
    const album = card.getByRole("link", { name: "Album ảnh cả nhóm (photos.app.goo.gl)" });
    await expect(album).toHaveAttribute("href", "https://photos.app.goo.gl/abc");
    await expect(album).toHaveAttribute("target", "_blank");
    await expect(album).toHaveAttribute("rel", "noopener noreferrer nofollow");
    await noOverflow(page);
    await expectNoSeriousA11y(page, album);

    const guest = await (await newDevice(browser)).newPage();
    await guest.goto(`/k/${slug}`); // máy chưa chọn tên
    await expect(guest.getByRole("link", { name: /Album ảnh cả nhóm/ })).toBeVisible();
    await expect(guest.getByRole("button", { name: /ghi chú/i })).toHaveCount(0);

    // Link quá dài: báo lỗi chứ không cắt âm thầm thành link hỏng.
    // (Đi qua tab Chi tiêu trước để lần lùi trang bên dưới là chuyển trang của Next, giữ state trang cũ.)
    await page.getByRole("link", { name: "Chi tiêu", exact: true }).click();
    await page.waitForURL(/\/chi-tieu$/);
    await page.getByRole("link", { name: "Kèo", exact: true }).click();
    await card.getByRole("button", { name: "Sửa ghi chú / ảnh" }).click();
    await sheet.getByLabel("Link album ảnh").fill(`https://a.vn/${"x".repeat(500)}`);
    await sheet.getByRole("button", { name: "Lưu" }).click();
    await expect(sheet.getByText("Link ảnh tối đa 500 ký tự")).toBeVisible();

    // Rời trang khi sheet đang mở rồi quay lại: sheet đã đóng.
    await page.goBack();
    await page.waitForURL(/\/chi-tieu$/);
    await page.goForward();
    await expect(album).toBeVisible();
    await expect(sheet).toHaveCount(0);

    // Mở lại vote thì ẩn, chốt lại thì hiện lại (R17).
    await main.getByRole("button", { name: "Chọn lại ngày đi" }).click();
    await main.getByRole("dialog").getByRole("button", { name: "Mở lại" }).click();
    await expect(main.getByRole("link", { name: "Chốt kèo" })).toBeVisible();
    await expect(album).toHaveCount(0);
    await main.getByRole("link", { name: "Chốt kèo" }).click();
    await main.getByRole("button", { name: "Chốt kèo" }).click();
    await expect(album).toBeVisible();

    // AC-07.2: Back sau khi chốt không về màn chốt; mở lại rồi vẫn chốt được lần nữa.
    await expect(page).toHaveURL(new RegExp(`/k/${slug}$`));
    await page.goBack();
    await expect(album).toBeVisible();
    await main.getByRole("button", { name: "Chọn lại ngày đi" }).click();
    await main.getByRole("dialog").getByRole("button", { name: "Mở lại" }).click();
    await main.getByRole("link", { name: "Chốt kèo" }).click();
    await main.getByRole("button", { name: "Chốt kèo" }).click();
    await expect(album).toBeVisible();

    // Xóa: để trống rồi lưu.
    await card.getByRole("button", { name: "Sửa ghi chú / ảnh" }).click();
    await sheet.getByLabel("Ghi chú").fill("");
    await sheet.getByLabel("Link album ảnh").fill("");
    await sheet.getByRole("button", { name: "Lưu" }).click();
    await expect(card.getByRole("button", { name: "+ Ghi chú / Link ảnh" })).toBeVisible();
    await expect(album).toHaveCount(0);
  });

  test("AC-09.10, AC-11.9: chip phân loại không bắt buộc, chạm lại là bỏ; S8 có nhãn; lịch sử ghi lần đổi", async ({
    browser,
  }) => {
    const page = await (await newDevice(browser)).newPage();
    const main = page.locator("main:visible");
    const slug = await closedTrip(page);
    await page.goto(`/k/${slug}/chi-tieu/them`);
    const kind = (name: string) =>
      main.getByRole("group", { name: /Phân loại/ }).getByRole("checkbox", { name, exact: true });

    await main.getByRole("textbox", { name: "Số tiền" }).fill("600000");
    await main.getByLabel("Cho việc gì").fill("Bia");
    await kind("Vui chơi").click();
    await expect(kind("Vui chơi")).toBeChecked();
    await kind("Vui chơi").click();
    await expect(kind("Vui chơi")).not.toBeChecked();
    await kind("Chỗ ở").click();
    await kind("Ăn uống").click();
    await expect(kind("Chỗ ở")).not.toBeChecked();
    await noOverflow(page);
    await expectNoSeriousA11y(page, main.getByRole("button", { name: "Lưu khoản chi" }));
    await main.getByRole("button", { name: "Lưu khoản chi" }).click();
    await page.waitForURL(/\/chi-tieu$/);

    const row = main.getByRole("listitem").filter({ hasText: "Bia" }).first();
    await expect(row.getByText("Ăn uống", { exact: true })).toBeVisible();
    await expectNoSeriousA11y(page, row);
    await row.getByRole("link", { name: "Sửa khoản Bia" }).click();
    await expect(kind("Ăn uống")).toBeChecked();
    await kind("Đi lại").click();
    await main.getByRole("button", { name: "Lưu khoản chi" }).click();
    await page.waitForURL(/\/chi-tieu$/);
    await expect(row.getByText("Đi lại", { exact: true })).toBeVisible();
    await row.getByRole("link", { name: "Lịch sử khoản Bia" }).click();
    await expect(main.getByText("Phân loại: Ăn uống → Đi lại")).toBeVisible();
  });
});
