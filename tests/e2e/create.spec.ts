import { expect, test } from "@playwright/test";
import { expectNoSeriousA11y, newDevice } from "./helpers";

// v1.5: chọn ngày theo dải hoặc từng ngày (AC-01.10), tạo kèo đã chốt sẵn (US-36).
test("@slice36 T7 và CN liền nhau là hai lựa chọn; dải 6 ngày chỉ cần 2 chạm; sửa kèo giữ nguyên", async ({
  browser,
}) => {
  const page = await (await newDevice(browser)).newPage();
  const main = page.locator("main:visible");
  const day = (d: number) => main.getByRole("button", { name: new RegExp(`^Ngày ${d}/`) });
  const picked = main.getByRole("list", { name: "Ngày đã chọn" }).getByRole("listitem");

  await page.goto("/tao");
  await expect(main.getByRole("link", { name: "Quay lại" })).toHaveAttribute("href", "/");
  await main.getByLabel("Tên của bạn").fill("Hùng");
  await main.getByRole("button", { name: "Tháng sau" }).click();
  await day(14).click();
  await expect(main.getByText(/Chạm tiếp ngày về/)).toBeVisible();
  await day(19).click();
  await expect(picked).toHaveCount(1);
  await expect(picked).toContainText(/14–19\/\d+ · 6 ngày/);
  await expect(day(16)).toHaveAttribute("aria-pressed", "true");
  await expectNoSeriousA11y(page, picked);
  await picked.getByRole("button", { name: /^Bỏ / }).click();
  await expect(main.getByText("Chưa chọn ngày nào")).toBeVisible();

  await main.getByRole("radio", { name: "Đi trong ngày" }).check();
  await day(16).click();
  await day(17).click();
  await expect(picked).toHaveCount(2);

  // Bỏ trống tên: câu báo đúng tên của ô, dữ liệu còn nguyên.
  await main.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await expect(main.getByText("Tên chuyến đi không được để trống")).toBeVisible();
  await expect(picked).toHaveCount(2);
  await main.getByLabel("Tên chuyến đi").fill("Cà phê cuối tuần");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  await main.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const url = page.url().replace(/\/chia-se$/, "");
  await page.goto(url);
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(2);
  await expect(main.getByText("Bạn rủ · 1/1 đã chọn")).toBeVisible();
  await expect(main.getByText("★ Nhiều người chọn nhất")).toHaveCount(0);

  await main.getByRole("link", { name: "Sửa kèo" }).click();
  await expect(picked).toHaveCount(2);
  await main.getByRole("button", { name: "Lưu thay đổi" }).click();
  await page.waitForURL(url);
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(2);
});

test("@slice36 AC-01.12, AC-02.9: bấm lưu ở cuối form mà thiếu ô phía trên → viền đỏ, tự cuộn tới; tên 'Đi …' không lặp chữ", async ({
  browser,
}) => {
  const page = await (await newDevice(browser)).newPage();
  const main = page.locator("main:visible");
  const submit = main.getByRole("button", { name: "Tạo chuyến đi" });
  const title = main.getByLabel("Tên chuyến đi");
  const name = main.getByLabel("Tên của bạn");
  const expectMarked = async (input: typeof title) => {
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveCSS("border-color", "rgb(180, 35, 24)");
  };

  await page.goto("/tao");
  await submit.click();
  await expectMarked(title);
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expectNoSeriousA11y(page, submit);
  await title.fill("Đi Đà Lạt");
  await expect(title).not.toHaveAttribute("aria-invalid");
  await submit.click();
  await expectMarked(name);
  await name.fill("Hùng");
  await submit.click();
  await expect(main.getByText("Chọn ít nhất 1 ngày")).toBeInViewport();

  // Thiếu tên mà link chỗ ở cũng sai: báo cả hai, cuộn tới ô trên cùng. Sửa xong ô nào thì hết báo ô đó.
  await main.getByRole("button", { name: "+ Thêm chỗ ở" }).click();
  await main.getByLabel("Tên chỗ ở 1").fill("Nhà nghỉ B");
  await main.getByLabel("Link chỗ ở 1").fill("example.com/b");
  await title.fill("");
  await submit.click();
  await expectMarked(title);
  await expect(main.getByLabel("Link chỗ ở 1")).toHaveAttribute("aria-invalid", "true");
  await main.getByLabel("Link chỗ ở 1").fill("https://example.com/b");
  await expect(main.getByText("Link chỗ ở cần bắt đầu bằng https://")).toHaveCount(0);
  await main.getByRole("button", { name: "Bỏ chỗ ở này" }).click();
  await title.fill("Đi Đà Lạt");

  // Kèo nhiều nơi: nơi có ô sai đang thu gọn thì tự mở, đúng ô sai viền đỏ.
  await main.getByRole("radio", { name: "Đang phân vân nhiều nơi" }).check();
  await main.getByRole("button", { name: "Tháng sau" }).click();
  await main.getByRole("button", { name: /^Ngày 14\// }).click();
  await main.getByRole("button", { name: /^\+ Thêm chỗ ở tại/ }).click();
  await main.getByLabel("Tên chỗ ở 1").fill("Homestay A");
  await main.getByLabel("Link chỗ ở 1").fill("example.com/a");
  await main.getByRole("button", { name: "+ Thêm nơi khác" }).click();
  await main.getByRole("button", { name: /^Ngày 16\// }).click();
  await submit.click();
  await expectMarked(main.getByLabel("Link chỗ ở 1"));
  await expect(main.getByLabel("Tên chỗ ở 1")).not.toHaveAttribute("aria-invalid");
  await main.getByLabel("Link chỗ ở 1").fill("https://example.com/a");
  await submit.click();
  await expectMarked(main.getByLabel("Nơi đi 2"));
  await expect(main.getByText("Có nơi chưa ghi tên, bạn ghi giúp nhé")).toBeInViewport();

  await main.getByRole("radio", { name: "Đã biết đi đâu" }).check();
  await submit.click();
  await page.waitForURL(/\/chia-se$/);
  await expect(main.getByLabel("Tin mời (sửa được)")).toHaveValue(/^Hùng rủ đi Đà Lạt nè!/);
  await expect(page).toHaveTitle("Hùng rủ đi Đà Lạt");
});

test("@slice36 đã chốt ngày đi rồi: tạo xong đủ 4 tab, tin mời không rủ chọn ngày", async ({
  browser,
}) => {
  const page = await (await newDevice(browser)).newPage();
  const main = page.locator("main:visible");
  const day = (d: number) => main.getByRole("button", { name: new RegExp(`^Ngày ${d}/`) });

  await page.goto("/tao");
  await main.getByLabel("Tên chuyến đi").fill("Nhậu ốc thứ 7");
  await main.getByLabel("Tên của bạn").fill("Hùng");
  await main.getByRole("button", { name: "Tháng sau" }).click();
  // Lỡ chọn hai ngày rồi mới đổi sang "Đã chốt": không tự bỏ ngày nào, báo tại chỗ.
  await main.getByRole("radio", { name: "Đi trong ngày" }).check();
  await day(16).click();
  await day(20).click();
  await main.getByRole("radio", { name: "Đã chốt ngày đi rồi" }).check();
  await main.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await expect(main.getByText("Đã chốt ngày rồi thì chỉ giữ một lựa chọn ngày")).toBeVisible();
  await day(16).click();
  await expectNoSeriousA11y(page, main.getByRole("button", { name: "Tạo chuyến đi" }));
  await main.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const invite = main.getByLabel("Tin mời (sửa được)");
  await expect(invite).toHaveValue(/^Hùng rủ đi Nhậu ốc thứ 7 nè! Chạm link xem ngày đi/);
  await expect(invite).not.toHaveValue(/chọn ngày/);
  await expect(main.getByText(/Gửi link để mọi người vào xem kèo nhé!/)).toBeVisible();

  await main.getByRole("link", { name: "Xem trang kèo" }).click();
  await expect(main.getByRole("region", { name: "Kèo đã chốt" }).getByText(/16\//)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Trang kèo" }).getByRole("link")).toHaveText([
    /Kèo/,
    /Lịch trình/,
    /Chi tiêu/,
    /Trả tiền/,
  ]);
  await main.getByRole("link", { name: "Thêm khoản chi" }).click();
  await expect(main.getByRole("heading", { name: "Thêm khoản chi" })).toBeVisible();
});
