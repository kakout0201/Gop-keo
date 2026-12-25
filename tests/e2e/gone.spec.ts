import { expect as baseExpect, test, type Browser, type Page } from "@playwright/test";
import { closeTrip, expectNoSeriousA11y, newDevice } from "./helpers";

// v1.5.1 — góc khuất: xóa hết khoản chi khi còn tiền phải hoàn, thứ đang mở bị người khác xóa, đủ 10 chỗ ở.
const expect = baseExpect.configure({ timeout: 15_000 });

const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
const mainOf = (page: Page) => page.locator("main:visible");

// Hùng tạo kèo tên bắt đầu bằng emoji, Khoa vào, Hùng chốt.
async function twoPeople(browser: Browser) {
  const hung = await (await newDevice(browser)).newPage();
  await hung.goto("/tao");
  await hung.getByLabel("Tên chuyến đi").fill("🌲 Đi Đà Lạt");
  await hung.getByLabel("Tên của bạn").fill("Hùng");
  await hung.getByRole("button", { name: "Tháng sau" }).click();
  await hung.getByRole("button", { name: /^Ngày 14\// }).click();
  await hung.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await hung.waitForURL(/\/chia-se$/);
  const slug = hung.url().split("/k/")[1].split("/")[0];
  const khoa = await (await newDevice(browser)).newPage();
  await khoa.goto(`/k/${slug}`);
  await mainOf(khoa).getByRole("button", { name: "Chọn tên của bạn" }).click();
  await khoa.getByLabel("Tên của bạn").fill("Khoa");
  await khoa.getByRole("button", { name: "Vào kèo" }).click();
  await expect(mainOf(khoa).getByRole("button", { name: "Sửa tên" })).toBeVisible();
  await closeTrip(hung, slug);
  return { hung, khoa, slug };
}

async function addExpense(page: Page, slug: string, amount: string, title: string) {
  await page.goto(`/k/${slug}/chi-tieu/them`);
  await page.getByLabel("Số tiền").fill(amount);
  await page.getByLabel("Cho việc gì").fill(title);
  await page.getByRole("button", { name: "Lưu khoản chi" }).click();
  await page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
}

async function openExpense(page: Page, slug: string, title: string) {
  await page.goto(`/k/${slug}/chi-tieu`);
  await mainOf(page)
    .getByRole("link", { name: new RegExp(title) })
    .click();
  await page.waitForURL(/\/chi-tieu\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("button", { name: "Lưu khoản chi" })).toBeVisible();
}

async function deleteOpenExpense(page: Page) {
  await page.getByRole("button", { name: "Xóa khoản chi" }).click();
  await page.getByRole("button", { name: "Xóa khoản này" }).click();
}

test("@gone AC-18.4, AC-22.5: xóa hết khoản chi vẫn thấy tiền phải hoàn; hoàn xong không có dòng ảo", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { hung, khoa, slug } = await twoPeople(browser);
  await expect(hung).toHaveTitle(/Hùng rủ đi 🌲 Đà Lạt/); // AC-02.9
  await addExpense(hung, slug, "600000", "Homestay");
  await khoa.goto(`/k/${slug}/tra-tien`);
  await khoa.getByRole("button", { name: /^Mình đã chuyển 300\.000\s₫ cho Hùng$/ }).click();
  await expect(khoa.getByText(/Đã ghi nhận bạn chuyển cho\s*Hùng/)).toBeVisible();
  await openExpense(hung, slug, "Homestay");
  await deleteOpenExpense(hung);
  await hung.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));

  // S8: hai bên đều thấy số của mình dù danh sách trống.
  await expect(mainOf(hung).getByText("Chưa có khoản chi nào")).toBeVisible();
  await expect(mainOf(hung).getByText("Bạn (Hùng) cần trả")).toBeVisible();
  await khoa.goto(`/k/${slug}/chi-tieu`);
  await expect(mainOf(khoa).getByText("Bạn (Khoa) được nhận lại")).toBeVisible();
  await noOverflow(khoa);

  // S6: người phải hoàn và người chờ nhận.
  await hung.goto(`/k/${slug}`);
  const owe = mainOf(hung).getByRole("region", { name: "Bạn cần hoàn lại" });
  await expect(owe).toContainText(/300\.000\s₫/);
  await expect(mainOf(hung).getByText("Chưa có khoản chi nào")).toHaveCount(0);
  await expect(mainOf(hung).getByRole("link", { name: /^Chi tiêu/ })).toBeVisible();
  await expect(mainOf(hung).getByRole("region", { name: "Cả nhóm đã trả" })).toBeVisible();
  await expectNoSeriousA11y(hung, owe);
  await noOverflow(hung);
  await khoa.goto(`/k/${slug}`);
  const wait = mainOf(khoa).getByRole("region", { name: "Bạn được nhận lại" });
  await expect(wait).toContainText(/300\.000\s₫/);
  await expect(wait).toContainText("chờ Hùng hoàn lại");
  await expectNoSeriousA11y(khoa, wait);

  // S10: thẻ hoàn lại có phần giải thích.
  await mainOf(hung)
    .getByRole("link", { name: /^Hoàn lại 300\.000\s₫ cho Khoa$/ })
    .click();
  await mainOf(hung).getByRole("button", { name: "Xem chi tiết" }).click();
  const why = hung.getByRole("dialog", { name: "Vì sao bạn hoàn lại số này?" });
  await expect(why).toContainText(
    /Khoa đã chuyển bạn 300\.000\s₫ − phần Khoa phải trả bạn 0\s₫ = bạn hoàn lại Khoa 300\.000\s₫/,
  );
  await expect(why).toContainText("Các khoản chi đã xóa hết");
  await expectNoSeriousA11y(hung, why);
  await noOverflow(hung);
  await hung.keyboard.press("Escape");
  await mainOf(hung)
    .getByRole("button", { name: /^Mình đã hoàn 300\.000\s₫ cho Khoa$/ })
    .click();
  await expect(hung.getByText(/Bạn không cần chuyển cho ai nữa\./)).toBeVisible();
  await hung.reload();
  await expect(
    mainOf(hung)
      .getByText(/✓ Đã (chuyển|hoàn)/)
      .first(),
  ).toBeVisible();
  await expect(mainOf(hung).getByText(/^Đã trả bạn/)).toHaveCount(0);
  await expect(mainOf(hung).getByText(/2\/2 lần chuyển/)).toHaveCount(0);
});

test("@gone AC-11.11: khoản chi vừa bị xóa thì về danh sách, không hiện 'Không tìm thấy kèo này'", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { hung, khoa, slug } = await twoPeople(browser);
  await addExpense(khoa, slug, "100000", "Nước suối");
  await addExpense(khoa, slug, "200000", "Taxi");
  const gone = "Khoản chi này vừa được xóa.";
  const backToList = async (page: Page) => {
    await page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
    await expect(page.getByText(gone)).toBeVisible();
    await expect(page.getByText("Không tìm thấy kèo này")).toHaveCount(0);
  };

  // Hùng đang sửa thì Khoa xóa; bấm Lưu.
  await openExpense(hung, slug, "Nước suối");
  const url = hung.url();
  await openExpense(khoa, slug, "Nước suối");
  await deleteOpenExpense(khoa);
  await khoa.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
  await hung.getByLabel("Cho việc gì").fill("Nước ngọt");
  await hung.getByRole("button", { name: "Lưu khoản chi" }).click();
  await backToList(hung);

  // Mở link khoản đã xóa.
  await hung.goto(url);
  await hung.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
  await expect(mainOf(hung).getByRole("link", { name: /Taxi/ })).toBeVisible();

  // Cả hai cùng bấm xóa.
  await openExpense(hung, slug, "Taxi");
  await openExpense(khoa, slug, "Taxi");
  await deleteOpenExpense(khoa);
  await khoa.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
  await deleteOpenExpense(hung);
  await backToList(hung);
});

test("@gone AC-30.9: mục lịch trình vừa bị xóa thì form chỉ còn câu báo và nút Đóng", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const { hung, khoa, slug } = await twoPeople(browser);
  await hung.goto(`/k/${slug}/lich-trinh`);
  await mainOf(hung).getByRole("button", { name: "Thêm vào Chuẩn bị" }).click();
  const dialog = mainOf(hung).getByRole("dialog");
  await dialog.getByLabel("Làm gì, ở đâu").fill("Mang loa");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toHaveCount(0);
  await khoa.goto(`/k/${slug}/lich-trinh`);
  for (const page of [hung, khoa])
    await mainOf(page).getByRole("button", { name: "Sửa Mang loa" }).click();
  const other = mainOf(khoa).getByRole("dialog");
  await other.getByRole("button", { name: "Xóa mục này" }).click();
  await other.getByRole("button", { name: "Bấm lần nữa để xóa" }).click();
  await expect(other).toHaveCount(0);
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Mục này vừa bị người khác xóa.");
  await expect(dialog.getByRole("button", { name: "Lưu" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Xóa mục này" })).toHaveCount(0);
  await expectNoSeriousA11y(hung, dialog);
  await dialog.getByRole("button", { name: "Đóng" }).click();
  await expect(dialog).toHaveCount(0);
});

test("@gone AC-33.7: nhiều nơi, đủ 10 chỗ ở thì nơi còn lại không mở được ô thứ 11", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const page = await (await newDevice(browser)).newPage();
  await page.goto("/tao");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("radio", { name: "Đang phân vân nhiều nơi" }).check();
  const fill = async (i: number, name: string, places: number) => {
    await page.getByLabel(`Nơi đi ${i}`).fill(name);
    await page.getByRole("button", { name: `+ Thêm chỗ ở tại ${name} (không bắt buộc)` }).click();
    for (let n = 1; n <= places; n += 1) {
      if (n > 1) await page.getByRole("button", { name: "+ Thêm chỗ ở", exact: true }).click();
      await page.getByLabel(`Tên chỗ ở ${n}`).fill(`KS ${n}`);
    }
  };
  await fill(1, "Huế", 6);
  await page.getByRole("button", { name: "+ Thêm nơi khác" }).click();
  await fill(2, "Đà Lạt", 4);
  await page.getByRole("button", { name: "+ Thêm nơi khác" }).click();
  await page.getByLabel("Nơi đi 3").fill("Sa Pa");
  const full = page.getByText("Đã đủ tối đa 10 chỗ ở cho cả kèo");
  await expect(full).toBeVisible();
  await expect(page.getByRole("button", { name: /Thêm chỗ ở tại Sa Pa/ })).toHaveCount(0);
  await expectNoSeriousA11y(page, full);
  await noOverflow(page);
});
