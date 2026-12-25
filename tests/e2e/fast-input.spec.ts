import { expect as baseExpect, test, type Page } from "@playwright/test";
import { closeTrip, expectNoSeriousA11y, newDevice } from "./helpers";

// Gói "Tối ưu thao tác 1 giây & Chống lỡ tay": chọn ngân hàng, gợi ý số tiền, giữ link/tin mời, Toast dưới tiêu đề.
const expect = baseExpect.configure({ timeout: 15_000 });
const LONG_TITLE = "Vũng Tàu 2N1Đ cả nhà mình đi tắm biển ăn hải sản cuối tháng"; // 2–3 dòng ở 360px

async function createTrip(page: Page, title = "Vũng Tàu 2N1Đ"): Promise<string> {
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill(title);
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: "+ Thêm chỗ ở (không bắt buộc)" }).click();
  await page.getByLabel("Tên chỗ ở 1").fill("Homestay Biển Xanh");
  const price = page.getByLabel("Giá mỗi đêm chỗ ở 1");
  // AC-01.7: toàn số 0 thì rời ô là xóa trắng.
  await price.fill("000");
  await price.blur();
  await expect(price).toHaveValue("");
  await price.fill("280");
  await expect(page.getByRole("group", { name: "Gợi ý số tiền" }).getByRole("button")).toHaveText([
    /280\.000\s₫/,
    /2\.800\.000\s₫/,
    /28\.000\.000\s₫/,
  ]);
  await expectNoSeriousA11y(page, price);
  await page.getByRole("button", { name: /^2\.800\.000\s₫$/ }).click();
  await expect(price).toHaveValue("2.800.000");
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  return page.url().split("/k/")[1].split("/")[0];
}

async function expectToastBelowTitle(page: Page, text: string) {
  const toast = page.getByRole("status").filter({ hasText: text });
  await expect(toast).toBeVisible();
  const [t, h] = [
    await toast.boundingBox(),
    await page.locator("main:visible").getByRole("heading", { level: 1 }).boundingBox(),
  ];
  expect(t!.y).toBeGreaterThanOrEqual(h!.y + h!.height);
  await expect(toast).toHaveCSS("pointer-events", "none");
}

test.describe("@fast thao tác 1 giây", () => {
  test("AC-01.4, AC-09.9: gợi ý số tiền; Toast không che tiêu đề dài", async ({ browser }) => {
    const context = await newDevice(browser);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const page = await context.newPage();
    const slug = await createTrip(page, LONG_TITLE);
    await page.getByRole("button", { name: "Copy link" }).click();
    await expectToastBelowTitle(page, "Đã copy link kèo.");

    await closeTrip(page, slug);
    // Vào S7 bằng nút ở S8 (không goto): Next giữ S8 ẩn, toast phải hiện khi S8 hiện lại.
    await page.goto(`/k/${slug}/chi-tieu`);
    await page.getByRole("link", { name: "Thêm khoản chi" }).click();
    await page.waitForURL(/\/them$/);
    const amount = page.getByLabel("Số tiền");
    const hints = page.getByRole("group", { name: "Gợi ý số tiền" }).getByRole("button");
    await amount.fill("15");
    await expect(hints).toHaveCount(3);
    await hints.filter({ hasText: /^1\.500\.000\s₫$/ }).click();
    await expect(amount).toHaveValue("1.500.000");
    await expect(hints).toHaveCount(0);
    // Số riêng: trần là số tiền của khoản (200.000 và 20.000 được, 2.000.000 thì không).
    await page.getByRole("radio", { name: "Chia không đều" }).check();
    const fixed = page.getByLabel("Phần của Hùng");
    await fixed.fill("20");
    await expect(hints).toHaveText([/^20\.000\s₫$/, /^200\.000\s₫$/]);
    await expectNoSeriousA11y(page, fixed);
    await hints.nth(1).click();
    await expect(fixed).toHaveValue("200.000");
    await fixed.fill("");

    await page.getByLabel("Cho việc gì").fill("Bia");
    await page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await page.waitForURL(/\/chi-tieu$/);
    await expectToastBelowTitle(page, "Đã lưu khoản Bia.");
  });

  test("AC-12.8: 8 chip ngân hàng, gõ tìm không dấu, Enter chỉ chọn khi chắc chắn", async ({
    browser,
  }) => {
    const page = await (await newDevice(browser)).newPage();
    const slug = await createTrip(page);
    await page.goto(`/k/${slug}/tra-tien/tai-khoan`);
    const banks = page.getByRole("radiogroup", { name: "Ngân hàng" });
    await expect(banks.getByRole("radio")).toHaveCount(8);
    await banks.getByRole("radio", { name: "Techcombank" }).click();
    await expect(banks.getByRole("radio", { name: "Techcombank" })).toBeChecked();

    const search = page.getByLabel("Tìm ngân hàng");
    await search.fill("viet"); // nhiều kết quả: Enter không tự chọn
    await search.press("Enter");
    await expect(banks.getByRole("radio", { name: "Techcombank" })).toBeChecked();
    await search.fill("agri");
    await search.press("Enter");
    await expect(banks.getByRole("radio", { name: "Agribank" })).toBeChecked();
    await expect(page).toHaveURL(/\/tai-khoan$/); // Enter không gửi form
    // Xóa ô tìm: ngân hàng ngoài 8 chip vẫn thấy là đang chọn.
    await search.fill("");
    await expect(banks.getByRole("radio")).toHaveCount(9);
    await expect(banks.getByRole("radio", { name: "Agribank" })).toBeChecked();
    await search.fill("zzz");
    await expect(page.getByText("Không tìm thấy ngân hàng này.")).toBeVisible();
    await expectNoSeriousA11y(page, search);

    await page.getByLabel("Số tài khoản").fill("000011112222");
    await expect(page.getByText(/Chuyển vào\s*Agribank/)).toBeVisible();
    await page.getByLabel("Tên chủ tài khoản").fill("Nguyễn Văn Hùng");
    await page.getByRole("button", { name: "Lưu tài khoản" }).click();
    await page.waitForURL(/\/tra-tien$/);
    await page.goto(`/k/${slug}/tra-tien/tai-khoan`);
    await expect(banks.getByRole("radio", { name: "Agribank" })).toBeChecked();
    const notice = page.getByText("Đang điền sẵn tài khoản đã lưu trên máy này (NGUYEN VAN HUNG).");
    await expect(notice).toHaveCount(0); // đã lưu ở kèo này rồi

    // AC-12.5: kèo khác trên cùng máy: điền sẵn, báo rõ, xóa trắng được (mượn máy).
    const other = await createTrip(page, "Nhậu ốc");
    await page.goto(`/k/${other}/tra-tien/tai-khoan`);
    await expect(page.getByLabel("Số tài khoản")).toHaveValue("000011112222");
    await expectNoSeriousA11y(page, notice);
    await page.getByRole("button", { name: "Xóa trắng" }).click();
    await expect(page.getByLabel("Số tài khoản")).toHaveValue("");
    await expect(page.getByLabel("Tên chủ tài khoản")).toHaveValue("");
    await expect(banks.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(notice).toHaveCount(0);
  });

  test("AC-02.5, AC-02.6: mất link thì nhắc và chèn lại; đổi mẫu lấy lại được tin đã sửa", async ({
    browser,
  }) => {
    const context = await newDevice(browser);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await context.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, "share", { value: undefined }),
    );
    const page = await context.newPage();
    const slug = await createTrip(page);
    const link = `${new URL(page.url()).origin}/k/${slug}`;
    const text = page.getByLabel("Tin mời (sửa được)");
    const insert = page.getByRole("button", { name: "Chèn lại link kèo" });
    const restore = page.getByRole("button", { name: "Lấy lại tin đã sửa" });
    await expect(insert).toHaveCount(0);

    await text.fill("Cả nhà vote giúp mình");
    await expectNoSeriousA11y(page, insert);
    await insert.click();
    await expect(text).toHaveValue(`Cả nhà vote giúp mình\n${link}`);
    await expect(insert).toHaveCount(0);
    await text.fill(`Vote ở ${link}đi`); // chữ dính liền sau link cũng làm hỏng link
    await expect(insert).toBeVisible();

    // Không bấm chèn mà copy luôn: link tự được nối.
    await text.fill("Vote đi");
    await page.getByRole("button", { name: "Copy tin mời gửi Zalo" }).click();
    await expectToastBelowTitle(page, "Đã copy tin mời.");
    // Clipboard của Windows đổi xuống dòng thành CRLF.
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replaceAll("\r\n", "\n")).toBe(`Vote đi\n${link}`);
    await expect(text).toHaveValue(`Vote đi\n${link}`);

    await page.getByRole("radio", { name: "Lịch sự" }).click();
    await expect(text).toHaveValue(/^Hùng mời cả nhóm/);
    await page.getByRole("radio", { name: "Ngắn gọn" }).click(); // chạm thử thêm mẫu vẫn lấy lại được
    await restore.click();
    await expect(text).toHaveValue(`Vote đi\n${link}`);
    await expect(page.getByRole("radio", { name: "Vui vẻ" })).toBeChecked();
    await expect(restore).toHaveCount(0);

    // AC-02.6: gõ tiếp thì hết "Lấy lại tin đã sửa", chữ vừa gõ không bị ghi đè.
    await page.getByRole("radio", { name: "Lịch sự" }).click();
    await expect(restore).toBeVisible();
    await text.pressSequentially("!");
    await expect(restore).toHaveCount(0);
    await page.getByRole("radio", { name: "Vui vẻ" }).click();

    // AC-02.8: xóa trắng rồi chạm lại đúng mẫu đang chọn thì câu mẫu trở lại; 3 mẫu nằm trên một hàng.
    await text.fill("");
    await page.getByRole("radio", { name: "Vui vẻ" }).click();
    await expect(text).toHaveValue(/^Hùng rủ đi Vũng Tàu 2N1Đ nè!/);
    const tops = await page
      .getByRole("radiogroup", { name: "Kiểu tin mời" })
      .getByRole("radio")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);
  });
});
