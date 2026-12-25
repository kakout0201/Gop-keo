import { expect as baseExpect, test } from "@playwright/test";
import { closeTrip, expectNoSeriousA11y, newDevice } from "./helpers";

// v1.4 PR 3 — ghim link tham khảo (US-34), ghi nhiều việc một lúc (US-35).
const expect = baseExpect.configure({ timeout: 15_000 });

test("@plan dán link tham khảo, ghi nhiều việc một lúc", async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await (await newDevice(browser)).newPage();
  const main = page.locator("main:visible");
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  for (const d of [14, 15])
    await page.getByRole("button", { name: new RegExp(`^Ngày ${d}/`) }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const slug = page.url().split("/k/")[1].split("/")[0];
  await closeTrip(page, slug);
  await page.goto(`/k/${slug}/lich-trinh`);
  const dialog = main.getByRole("dialog");

  // AC-34.1: sai link thì báo; dán cả câu của TikTok thì chỉ lấy link.
  await main.getByRole("button", { name: /^\+ Dán link tham khảo/ }).click();
  const link = dialog.getByRole("textbox");
  await link.fill("tiktok.com/abc");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog.getByText("Link cần bắt đầu bằng https://")).toBeVisible();
  await expectNoSeriousA11y(page, link);
  await link.fill("Xem video này nè! https://vt.tiktok.com/abc/ #vungtau");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByRole("link", { name: /Mở link \(vt\.tiktok\.com\)/ })).toHaveAttribute(
    "href",
    "https://vt.tiktok.com/abc/",
  );

  // AC-35.1: chữ đã gõ ở form một việc đi theo; xem trước đúng giờ; dòng không có giờ vẫn được.
  await main.getByRole("button", { name: "Thêm vào Ngày 1" }).click();
  await dialog.getByLabel("Làm gì, ở đâu").fill("7h30 Ăn bánh khọt");
  await dialog.getByRole("button", { name: "Có nhiều việc? Ghi một lúc" }).click();
  const lines = dialog.getByLabel(/^Mỗi dòng một việc/);
  await expect(lines).toHaveValue("7h30 Ăn bánh khọt");
  await lines.fill("7h30 Ăn bánh khọt\n2h chiều tắm biển\n\n- Chụp hình ở hải đăng");
  const preview = dialog.getByRole("region", { name: "Xem trước" });
  await expect(preview.getByRole("listitem")).toHaveText([
    "07:30Ăn bánh khọt",
    "14:00tắm biển",
    "–Chụp hình ở hải đăng",
  ]);
  await expectNoSeriousA11y(page, preview);
  // Giờ gõ sai thì báo ngay ở dòng đó.
  const right = await lines.inputValue();
  await lines.fill("25h Ăn khuya\n7h Ăn sáng\n7h5 Ăn phở\n7.30 Cà phê\n7.300 gửi xe");
  await expect(preview.getByRole("listitem")).toHaveText([
    "–25h Ăn khuyaGiờ chưa đúng nên sẽ lưu không có giờ",
    "07:00Ăn sáng",
    "–7h5 Ăn phởGiờ chưa rõ (gõ 7h05 hoặc 7h50), nên sẽ lưu không có giờ",
    "07:30Cà phê",
    "–7.300 gửi xe",
  ]);
  await expectNoSeriousA11y(page, preview);
  await lines.fill(right);

  // Lỡ chạm ra ngoài: mở lại vẫn còn chữ.
  await page.mouse.click(180, 20);
  await expect(dialog).toHaveCount(0);
  await main.getByRole("button", { name: "Thêm vào Ngày 1" }).click();
  await expect(lines).toHaveValue(/tắm biển/);

  // AC-35.2: mất mạng thì báo, chữ còn nguyên; bấm dồn chỉ thêm một lần.
  const save = dialog.getByRole("button", { name: "Thêm 3 việc" });
  await page.context().setOffline(true);
  await save.click();
  await expect(dialog.getByText(/Mất kết nối/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(lines).toHaveValue(/tắm biển/);
  await save.evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await expect(dialog).toHaveCount(0);
  const day1 = main.getByRole("region", { name: "Ngày 1" });
  await expect(day1.getByRole("listitem")).toHaveCount(3);
  await expect(day1.getByRole("listitem").last()).toContainText("Chụp hình ở hải đăng");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );

  // Người chưa chọn tên: mở được link, không sửa được. Bỏ link: xóa trắng rồi lưu.
  const guest = await (await newDevice(browser)).newPage();
  await guest.goto(`/k/${slug}/lich-trinh`);
  await expect(guest.getByRole("link", { name: /vt\.tiktok\.com/ })).toBeVisible();
  await expect(guest.getByRole("button", { name: /link tham khảo/ })).toHaveCount(0);
  await main.getByRole("button", { name: "Sửa link tham khảo" }).click();
  await link.fill("");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(main.getByRole("button", { name: /^\+ Dán link tham khảo/ })).toBeVisible();
});
