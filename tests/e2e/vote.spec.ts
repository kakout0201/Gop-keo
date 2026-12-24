import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11y, newDevice } from "./helpers";

// E2E 1 (05-test-plan §4) tới bước vote: Hùng tạo kèo → link → Tuấn (máy khác) vote → "Bạn là ai?" → đã lưu.
// Mỗi máy là một browser context riêng, IP riêng (newDevice).

async function createTripAsHung(page: Page): Promise<string> {
  await page.goto("/tao");
  await expect(page.getByRole("heading", { name: "Tạo chuyến đi" })).toBeVisible();
  await expectNoSeriousA11y(page, page.getByRole("button", { name: "Tạo chuyến đi" }));
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  // Sang tháng sau để chắc chắn là ngày tương lai, chọn 14 và 15.
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: /^Ngày 15\// }).click();
  await expect(page.getByText(/Đã chọn: 14–15\/\d+/)).toBeVisible();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/k\/[A-Za-z0-9]{16}\/chia-se$/);
  const slug = page.url().split("/k/")[1].split("/")[0];
  await expect(page.getByText("Kèo của bạn đã sẵn sàng")).toBeVisible();
  await expect(page.getByLabel("Tin mời (sửa được)")).toHaveValue(
    /^Hùng rủ đi Vũng Tàu 2N1Đ nè! Chạm link chọn ngày bạn đi được/,
  );
  await expect(
    page.getByText("Đã có bạn (Hùng) · Gửi link để mọi người vào chọn ngày nhé!"),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Trang kèo" })).toHaveCount(0); // S2 không có thanh tab
  await expectNoSeriousA11y(
    page,
    page.getByText("Đã có bạn (Hùng) · Gửi link để mọi người vào chọn ngày nhé!"),
  );
  return slug;
}

test.describe("@slice02b tạo kèo và vote", () => {
  test("Hùng tạo kèo, Tuấn mở link không cần nhập gì, chạm vote, chọn tên, thấy đã lưu", async ({
    browser,
  }) => {
    const hung = await newDevice(browser);
    const hungPage = await hung.newPage();
    const slug = await createTripAsHung(hungPage);

    const tuan = await newDevice(browser);
    const page = await tuan.newPage();
    await page.goto(`/k/${slug}`);
    await expect(page.getByRole("heading", { name: "Vũng Tàu 2N1Đ" })).toBeVisible();
    await expect(page.getByText("0/1 người đã chọn")).toBeVisible();
    await expect(page).toHaveTitle("Hùng rủ đi Vũng Tàu 2N1Đ"); // thẻ xem trước khi dán vào Zalo (D2)
    await expect(page.getByText("Lần đầu chạm sẽ hỏi tên bạn. Không cần mật khẩu.")).toBeVisible();
    expect((await tuan.cookies()).some((c) => c.name === "gk_device")).toBe(false); // AC-03.1
    await expectNoSeriousA11y(page, page.getByRole("checkbox").first());

    await page.getByRole("checkbox").first().click();
    const sheet = page.getByRole("dialog", { name: "Bạn là ai trong nhóm?" });
    await expectNoSeriousA11y(page, sheet.getByRole("button", { name: "Vào kèo" }));
    await page.getByLabel("Tên của bạn").fill("Tuấn");
    await page.getByRole("button", { name: "Vào kèo" }).click();
    await expect(page.getByText("Đã lưu lựa chọn của Tuấn!")).toBeVisible();
    await expect(page.getByText("bạn đã chọn")).toBeVisible();
    await expect(page.getByText(/Bạn là\s*Tuấn/)).toBeVisible();
    await expect(page.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "true");
    await expect(page.getByText("✓ Đã lưu lựa chọn của bạn.")).toBeVisible();
    const cookie = (await tuan.cookies()).find((c) => c.name === "gk_device");
    expect(cookie?.httpOnly).toBe(true);

    // Kèo chưa chốt: chỉ có màn chọn ngày, không có thanh tab (R2).
    await hungPage.goto(`/k/${slug}`);
    await expect(
      hungPage
        .getByText(/Bạn rủ · 1\/2 đã chọn · còn Hùng/)
        .or(hungPage.getByText(/Bạn rủ · 1\/2 đã chọn/)),
    ).toBeVisible();
    await expect(hungPage.getByRole("navigation", { name: "Trang kèo" })).toHaveCount(0);

    // Chạm lại để bỏ phiếu (1 chạm).
    await page.getByRole("checkbox").first().click();
    await expect(page.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "false");
    await expect(page.getByText("✓ Đã lưu lựa chọn của bạn.")).toHaveCount(0);

    await hung.close();
    await tuan.close();
  });

  test("gõ tên trùng (bỏ dấu) → hỏi 'Bạn là … này à?'", async ({ browser }) => {
    const hung = await newDevice(browser);
    const hungPage = await hung.newPage();
    const slug = await createTripAsHung(hungPage);
    const other = await newDevice(browser);
    const page = await other.newPage();
    await page.goto(`/k/${slug}`);
    await page.getByRole("checkbox").first().click();
    await page.getByLabel("Tên của bạn").fill("hung");
    await page.getByRole("button", { name: "Vào kèo" }).click();
    await expect(page.getByText('Đã có "Hùng" trong kèo. Bạn là Hùng này à?')).toBeVisible();
    await page.getByRole("button", { name: "Đúng, mình là Hùng" }).click();
    await expect(
      page.getByText("Tên Hùng đang được dùng trên một máy khác. Đây là bạn trên máy mới?"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Đúng, mình là Hùng" }).click();
    await expect(page.getByText("Đã lưu lựa chọn của Hùng!")).toBeVisible();
    // Kèo chưa chốt nên chưa có tab Chi tiêu: máy gốc vẫn thấy có máy khác nhận tên mình (R12).
    await hungPage.goto(`/k/${slug}`);
    await hungPage.getByText("Xem hoạt động của kèo").click();
    await expect(hungPage.getByText("Hùng vừa mở kèo trên một máy khác")).toBeVisible();
    await hung.close();
    await other.close();
  });

  test("chọn tên xong chạm ngay lựa chọn thứ hai → lưu luôn, không hỏi lại tên", async ({
    browser,
  }) => {
    const hung = await newDevice(browser);
    const slug = await createTripAsHung(await hung.newPage());
    const tuan = await newDevice(browser);
    const page = await tuan.newPage();
    await page.goto(`/k/${slug}`);
    await page.getByRole("checkbox").first().click();
    await page.getByLabel("Tên của bạn").fill("Tuấn");
    await page.getByRole("button", { name: "Vào kèo" }).click();
    await expect(page.getByText("Đã lưu lựa chọn của Tuấn!")).toBeVisible();
    // Chạm ngay, không đợi trang tải lại xong. Chờ Server Action lưu xong (POST) trước khi tải lại trang.
    const saved = page.waitForResponse((r) => r.request().method() === "POST");
    await page.getByRole("checkbox").first().click();
    await expect(page.getByRole("dialog", { name: "Bạn là ai trong nhóm?" })).toHaveCount(0);
    await expect(page.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "false");
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await expect(page.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "false");
    await hung.close();
    await tuan.close();
  });

  test("mất mạng khi vote → lựa chọn quay lại và báo lỗi", async ({ browser }) => {
    const hung = await newDevice(browser);
    const page = await hung.newPage();
    const slug = await createTripAsHung(page);
    await page.goto(`/k/${slug}`);
    await hung.setOffline(true);
    await page.getByRole("checkbox").first().click();
    await expect(page.getByText("Mất kết nối, chưa lưu được. Bạn thử lại nhé.")).toBeVisible();
    await expect(page.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "false");
    await hung.setOffline(false);
    await hung.close();
  });

  test("link kèo sai → trang không tìm thấy", async ({ page }) => {
    await page.goto("/k/AAAAAAAAAAAAAAAA");
    await expect(page.getByText("Không tìm thấy kèo này")).toBeVisible();
  });
});
