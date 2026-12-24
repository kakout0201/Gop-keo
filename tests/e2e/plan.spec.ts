import { expect as baseExpect, test } from "@playwright/test";
import { expectNoSeriousA11y, expectOneLine, newDevice, voteAndSave } from "./helpers";

// v1.3 PR 2 — lịch trình (AC-30), sửa tên (AC-31), "Kèo của bạn" (AC-32), đếm ngược (AC-06.5).
const expect = baseExpect.configure({ timeout: 15_000 });

test("@plan lên lịch trình cả nhóm, sửa tên, quay lại từ trang chủ", async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await (await newDevice(browser)).newPage();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const main = page.locator("main:visible");

  // AC-32: máy mới chưa có gì.
  await page.goto("/");
  await expect(main.getByRole("link", { name: "Tạo chuyến đi" })).toBeVisible();
  await expect(main.getByText("Kèo của bạn")).toHaveCount(0);

  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Đà Lạt 3N2Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  for (const d of [14, 16])
    await page.getByRole("button", { name: new RegExp(`^Ngày ${d}/`) }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const url = page.url().replace(/\/chia-se$/, "");

  // AC-30.1: chốt xong mới có thanh tab và lịch trình; mỗi ngày có ngày tháng. AC-06.5: đếm ngược.
  await page.goto(url);
  const nav = page.getByRole("navigation", { name: "Trang kèo" });
  await expect(main.getByRole("checkbox").first()).toBeVisible();
  await expect(nav).toHaveCount(0);
  await main.getByRole("link", { name: "Chốt kèo" }).click();
  await main.getByRole("button", { name: "Chốt kèo" }).click();
  await expectOneLine(main.getByText(/^Còn \d+ ngày$/));
  for (const label of ["Kèo", "Lịch trình", "Chi tiêu", "Trả tiền"])
    await expectOneLine(nav.getByText(label, { exact: true }));
  await nav.getByRole("link", { name: "Lịch trình" }).click();
  await expect(main.getByText(/Chưa có gì trong lịch trình/)).toBeVisible();
  await expect(main.getByRole("heading", { name: /^Ngày 3 · / })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Ngày 4" })).toHaveCount(0);

  const dialog = main.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Lưu" });
  const add = async (day: string, title: string, time?: string) => {
    await main.getByRole("button", { name: `Thêm vào ${day}` }).click();
    await dialog.getByLabel("Làm gì, ở đâu").fill(title);
    if (time) await dialog.getByLabel(/^Mấy giờ/).fill(time);
    // AC-30.5: bấm dồn chỉ thêm một mục.
    await save.evaluate((b: HTMLElement) => {
      b.click();
      b.click();
    });
    await expect(dialog).toHaveCount(0);
    await expect(main.getByText(title, { exact: true })).toHaveCount(1);
  };

  // AC-30.2: thiếu tên thì báo; xếp theo giờ dù thêm ngược.
  await main.getByRole("button", { name: "Thêm vào Ngày 1" }).click();
  await save.click();
  await expect(dialog.getByText("Tên hoạt động không được để trống")).toBeVisible();
  await dialog.getByLabel("Làm gì, ở đâu").fill("Ăn");
  await dialog.getByLabel(/^Link bản đồ/).fill("maps.app.goo.gl/abc");
  await save.click();
  await expect(dialog.getByText("Link cần bắt đầu bằng https://")).toBeVisible();
  await expectNoSeriousA11y(page, save);
  await dialog.getByRole("button", { name: "Thôi" }).click();
  await add("Ngày 1", "Ăn tối lẩu gà lá é", "18:30");
  await add("Ngày 1", "Xe đón ở Quận 1", "05:00");
  const day1 = main.getByRole("region", { name: "Ngày 1" });
  await expect(day1.getByRole("listitem").first()).toContainText("05:00Xe đón ở Quận 1");

  // Người mới vào bằng link: xem được, chọn tên rồi mới sửa được.
  const linh = await (await newDevice(browser)).newPage();
  const lm = linh.locator("main:visible");
  await linh.goto(`${url}/lich-trinh`);
  await expect(lm.getByText("Xe đón ở Quận 1")).toBeVisible();
  await expect(lm.getByRole("button", { name: /^Thêm vào|^Sửa/ })).toHaveCount(0);
  await lm.getByRole("button", { name: "Chọn tên của bạn" }).click();
  await linh.getByLabel("Tên của bạn").fill("Linhh");
  await linh.getByRole("button", { name: "Vào kèo" }).click();

  // AC-30.3: việc chuẩn bị không có ô giờ, giao cho một người, tích xong được.
  await lm.getByRole("button", { name: "Thêm vào Chuẩn bị" }).click();
  const ld = lm.getByRole("dialog");
  await expect(ld.getByLabel(/^Mấy giờ/)).toHaveCount(0);
  await ld.getByLabel("Làm gì, ở đâu").fill("Mang loa");
  await ld.getByRole("radio", { name: "Hùng" }).click();
  await ld.getByRole("button", { name: "Lưu" }).click();
  await expect(lm.getByText("Hùng lo")).toBeVisible();
  const tick = lm.getByRole("checkbox", { name: "Đã xong: Mang loa" });
  await voteAndSave(linh, () => tick.click()); // lưu xong mới tải lại trang
  await expect(tick).toBeChecked();
  await linh.reload();
  await expect(tick).toBeChecked();

  // AC-30.8: đang lưu mà bấm ra ngoài thì form chưa đóng, lỗi (nếu có) không bị giấu.
  await lm.getByRole("button", { name: "Thêm vào Ngày 3" }).click();
  await ld.getByLabel("Làm gì, ở đâu").fill("Trả xe máy");
  await linh.route("**/lich-trinh", async (route) => {
    if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 1_000));
    await route.continue();
  });
  await ld.getByRole("button", { name: "Lưu" }).click();
  await linh.keyboard.press("Escape");
  await expect(ld.getByRole("button", { name: "Đang lưu…" })).toBeVisible();
  await expect(ld).toHaveCount(0);
  await expect(lm.getByText("Trả xe máy")).toBeVisible();
  await linh.unroute("**/lich-trinh");

  // AC-30.7: mất mạng thì báo, chữ đang gõ còn nguyên, kể cả khi trang tới lượt tự tải lại.
  await lm.getByRole("button", { name: "Thêm vào Ngày 3" }).click();
  await ld.getByLabel("Làm gì, ở đâu").fill("Mua quà");
  await linh.context().setOffline(true);
  await ld.getByRole("button", { name: "Lưu" }).click();
  await expect(ld.getByText(/Mất kết nối/)).toBeVisible();
  await linh.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await linh.waitForTimeout(500); // đủ để một lần tải lại (nếu có) xóa mất form
  await expect(ld.getByLabel("Làm gì, ở đâu")).toHaveValue("Mua quà");
  await linh.context().setOffline(false);
  await ld.getByRole("button", { name: "Lưu" }).click();
  await expect(lm.getByText("Mua quà")).toBeVisible();

  // AC-30.4: hai người cùng sửa: người sau được báo, chữ đang gõ còn nguyên, bấm lần nữa mới ghi đè.
  await main.getByRole("button", { name: "Sửa Ăn tối lẩu gà lá é" }).click();
  await dialog.getByLabel("Làm gì, ở đâu").fill("Ăn tối nướng ngói");
  await lm.getByRole("button", { name: "Sửa Ăn tối lẩu gà lá é" }).click();
  await ld.getByRole("radio", { name: "Ngày 2" }).click();
  await ld.getByRole("button", { name: "Lưu" }).click();
  await expect(ld).toHaveCount(0);
  await save.click();
  await expect(dialog.getByText(/Người khác vừa sửa mục này/)).toBeVisible();
  await expect(dialog.getByLabel("Làm gì, ở đâu")).toHaveValue("Ăn tối nướng ngói");
  await expect(async () => {
    if (await save.isVisible()) await save.click();
    await expect(dialog).toHaveCount(0, { timeout: 2_000 });
  }).toPass();
  await expect(main.getByText("Ăn tối nướng ngói")).toBeVisible();

  // AC-31: sửa tên gõ nhầm; trùng tên người khác thì báo.
  await linh.goto(url);
  await lm.getByRole("button", { name: "Sửa tên" }).click();
  await ld.getByLabel("Tên mới").fill("Hùng");
  await ld.getByRole("button", { name: "Lưu tên mới" }).click();
  await expect(ld.getByText(/đã có người tên này/)).toBeVisible();
  await ld.getByLabel("Tên mới").fill("Linh");
  await ld.getByRole("button", { name: "Lưu tên mới" }).click();
  await expect(ld).toHaveCount(0);
  await expect(lm.getByText(/Bạn là\s*Linh\s*·/)).toBeVisible();

  // R2: mở lại để chọn ngày thì lịch trình đã ghi vẫn mở được; S6 có lối vào lịch trình.
  await page.goto(url);
  await main.getByRole("button", { name: "Chọn lại ngày đi" }).click();
  await main.getByRole("dialog").getByRole("button", { name: "Mở lại" }).click();
  await expect(main.getByRole("link", { name: "Chốt kèo" })).toBeVisible();
  await expect(nav).toBeVisible();
  await page.goto(`${url}/chot`);
  await page.getByRole("button", { name: "Chốt kèo" }).click();
  await main.getByRole("link", { name: /^Lịch trình\s*5 mục$/ }).click();
  await expect(main.getByRole("heading", { name: /^Ngày 1 · (T\d|CN) 14\/\d+$/ })).toBeVisible();

  await main.getByRole("button", { name: "Copy lịch trình gửi Zalo" }).click();
  await expect(main.getByText("Đã copy. Mở Zalo và dán vào nhóm.")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("- 05:00 Xe đón ở Quận 1");
  expect(copied).toContain("✓ Mang loa (Hùng lo)");
  expect(copied).toContain(`${url}/lich-trinh`);

  // AC-30.6: xóa phải bấm hai lần; hoạt động ghi ai xóa gì.
  await main.getByRole("button", { name: "Sửa Xe đón ở Quận 1" }).click();
  await dialog.getByRole("button", { name: "Xóa mục này" }).click();
  await dialog.getByRole("button", { name: "Bấm lần nữa để xóa" }).click();
  await expect(main.getByText("Xe đón ở Quận 1")).toHaveCount(0);
  await expectNoSeriousA11y(page, main.getByText("Mang loa"));
  expect(
    await page.evaluate(
      (w) => document.documentElement.scrollWidth <= w,
      page.viewportSize()!.width,
    ),
  ).toBe(true);
  await page.goto(`${url}/chi-tieu`);
  await expect(main.getByText('Hùng xóa "Xe đón ở Quận 1" khỏi lịch trình')).toBeVisible();

  // AC-32: trang chủ có kèo của mình, bấm vào là tới.
  await page.goto("/");
  await main.getByRole("link", { name: /^Đà Lạt 3N2Đ\s*Đã chốt/ }).click();
  await page.waitForURL(url);
});
