import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11y, newDevice, voteAndSave } from "./helpers";

// Slice 03 (US-06, US-07, US-08): Hùng tạo kèo 2 lựa chọn ngày + 1 chỗ → Tuấn vote 21–22 → Hùng chốt (S5 chọn sẵn
// nhiều phiếu nhất) → cả hai thấy thẻ ghim (S6) → mở lại vote (phiếu còn) → sửa kèo bỏ lựa chọn 21–22 (phiếu mất).

async function createTrip(page: Page): Promise<string> {
  await page.goto("/tao");
  await expect(page.getByRole("button", { name: "Tạo kèo" })).toBeVisible();
  await page.getByLabel("Tên kèo").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  for (const d of [14, 15, 21, 22]) {
    await page.getByRole("button", { name: new RegExp(`^Ngày ${d}/`) }).click();
  }
  await page.getByRole("button", { name: "+ Thêm chỗ (không bắt buộc)" }).click();
  await page.getByLabel("Tên chỗ 1").fill("Homestay Biển Xanh");
  await page.getByLabel("Giá mỗi đêm chỗ 1").fill("2800000");
  await page.getByRole("button", { name: "Tạo kèo" }).click();
  await page.waitForURL(/\/k\/[A-Za-z0-9]{16}\/chia-se$/);
  return page.url().split("/k/")[1].split("/")[0];
}

test.describe("@slice03 chốt kèo, mở lại vote, sửa kèo", () => {
  test("Hùng chốt kèo, mọi máy thấy thẻ ghim; mở lại vote giữ phiếu; sửa kèo bỏ lựa chọn thì phiếu mất", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const hung = await newDevice(browser);
    const hungPage = await hung.newPage();
    const slug = await createTrip(hungPage);

    // Tuấn vote 21–22 và chỗ.
    const tuan = await newDevice(browser);
    const page = await tuan.newPage();
    await page.goto(`/k/${slug}`);
    await page.getByRole("checkbox", { name: /21–22\// }).click();
    await page.getByLabel("Tên của bạn").fill("Tuấn");
    await page.getByRole("button", { name: "Vào kèo" }).click();
    await expect(page.getByText("Đã lưu vote của Tuấn!")).toBeVisible();
    await voteAndSave(page, () =>
      page.getByRole("checkbox", { name: /Homestay Biển Xanh/ }).click(),
    );
    await expect(page.getByRole("checkbox", { name: /Homestay Biển Xanh/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    // Thành viên thường không thấy nút chốt/sửa (AC-06.3).
    await expect(page.getByRole("link", { name: "Chốt kèo" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Sửa kèo" })).toHaveCount(0);

    // S5: chọn sẵn phương án nhiều phiếu nhất, câu "Còn … chưa vote" (AC-06.1).
    await hungPage.goto(`/k/${slug}`);
    await hungPage.getByRole("link", { name: "Chốt kèo" }).click();
    await hungPage.waitForURL(`**/k/${slug}/chot`);
    await expect(hungPage.getByRole("heading", { name: "Chốt kèo thôi!" })).toBeVisible();
    await expect(hungPage.getByRole("radio", { name: /21–22\// })).toBeChecked();
    await expect(hungPage.getByRole("radio", { name: /Homestay Biển Xanh/ })).toBeChecked();
    await expect(hungPage.getByText("★ Nhiều phiếu nhất").first()).toBeVisible();
    await expectNoSeriousA11y(hungPage, hungPage.getByRole("button", { name: "Chốt kèo" }));
    await hungPage.getByRole("button", { name: "Chốt kèo" }).click();

    // S6 (AC-06.2, AC-10.3): thẻ ghim, trạng thái trống chi tiêu, toast.
    await hungPage.waitForURL(new RegExp(`/k/${slug}(?:[?].*)?$`));
    const pinned = hungPage.getByRole("region", { name: "Kèo đã chốt" });
    await expect(pinned.getByText("Đã chốt")).toBeVisible();
    await expect(pinned.getByText(/21–22\//)).toBeVisible();
    await expect(pinned.getByText(/Homestay Biển Xanh · 2\.800\.000\s₫\/đêm/)).toBeVisible();
    await expect(pinned.getByText("2 người đi")).toBeVisible();
    await expect(hungPage.getByText("Chốt kèo rồi! Cả nhóm đã thấy thẻ này.")).toBeVisible();
    await expect(hungPage.getByText("Chưa có khoản chi nào")).toBeVisible();
    await expect(hungPage.getByRole("link", { name: "Thêm khoản chi" })).toHaveAttribute(
      "href",
      `/k/${slug}/chi-tieu/them`,
    );
    // Sau khi hiện toast, địa chỉ bỏ "?da-chot=1"; chờ xong điều hướng đó (tiêu đề trang có lại) rồi mới quét axe.
    await expect(hungPage).toHaveURL(new RegExp(`/k/${slug}$`));
    await expect(hungPage).toHaveTitle("Hùng rủ đi Vũng Tàu 2N1Đ");
    await expectNoSeriousA11y(hungPage, pinned);

    // Máy Tuấn: thấy thẻ ghim, không vote được nữa, không có nút mở lại.
    await page.goto(`/k/${slug}`);
    await expect(
      page.getByRole("region", { name: "Kèo đã chốt" }).getByText(/21–22\//),
    ).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Mở lại vote" })).toHaveCount(0);

    // Mở lại vote (AC-07.1): xác nhận → thẻ ghim mất, phiếu cũ còn.
    await hungPage.getByRole("button", { name: "Mở lại vote" }).click();
    const dialog = hungPage.getByRole("dialog", { name: "Mở lại vote?" });
    await expectNoSeriousA11y(hungPage, dialog.getByRole("button", { name: "Mở lại" }));
    await dialog.getByRole("button", { name: "Mở lại" }).click();
    await expect(hungPage.getByRole("region", { name: "Kèo đã chốt" })).toHaveCount(0);
    await expect(hungPage.getByRole("checkbox", { name: /21–22\/.*1 phiếu/ })).toBeVisible();

    // Sửa kèo (AC-08.1): bỏ 21–22 → lựa chọn và phiếu của nó mất, 14–15 còn.
    await hungPage.getByRole("link", { name: "Sửa kèo" }).click();
    await hungPage.waitForURL(`**/k/${slug}/sua`);
    await expect(hungPage.getByLabel("Tên kèo")).toHaveValue("Vũng Tàu 2N1Đ");
    await expectNoSeriousA11y(hungPage, hungPage.getByRole("button", { name: "Lưu thay đổi" }));
    // Lịch mở sẵn ở tháng của ngày đã chọn sớm nhất.
    await hungPage.getByRole("button", { name: /^Ngày 21\// }).click();
    await hungPage.getByRole("button", { name: /^Ngày 22\// }).click();
    await hungPage.getByRole("button", { name: "Lưu thay đổi" }).click();
    await hungPage.waitForURL(new RegExp(`/k/${slug}(?:[?].*)?$`));
    await expect(hungPage.getByRole("checkbox", { name: /14–15\// })).toBeVisible();
    await expect(hungPage.getByRole("checkbox", { name: /21–22\// })).toHaveCount(0);
    await expect(
      hungPage.getByRole("checkbox", { name: /Homestay Biển Xanh.*1 phiếu/ }),
    ).toBeVisible();

    await hung.close();
    await tuan.close();
  });
});
