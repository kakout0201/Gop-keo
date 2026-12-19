import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11y, newDevice } from "./helpers";

// Slice 08 — "Tạo kèo mới với nhóm này" (AC-26.1..26.4): kèo đã chốt có lối tắt; /tao?tu= điền sẵn tên và nêu nhóm
// cũ; bạn cũ mở link kèo mới thấy tên mình gợi ý sẵn. Không sao chép số TK, không gắn máy thay ai.

async function createTrip(page: Page, title: string, name = "Hùng"): Promise<string> {
  await expect(page.getByRole("button", { name: "Tạo kèo" })).toBeVisible();
  await page.getByLabel("Tên kèo").fill(title);
  const nameBox = page.getByLabel("Tên của bạn");
  if ((await nameBox.inputValue()) === "") await nameBox.fill(name);
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: "Tạo kèo" }).click();
  await page.waitForURL(/\/k\/[A-Za-z0-9]{16}\/chia-se$/);
  return page.url().split("/k/")[1].split("/")[0];
}

test.describe("@slice08 tạo kèo mới với nhóm này", () => {
  test("kèo đã chốt → lối tắt → /tao điền sẵn Hùng, nêu Tuấn; Tuấn mở kèo mới thấy tên gợi ý", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const hung = await newDevice(browser);
    const hp = await hung.newPage();
    await hp.goto("/tao");
    const slug = await createTrip(hp, "Vũng Tàu 2N1Đ");

    const tuan = await newDevice(browser);
    const tp = await tuan.newPage();
    await tp.goto(`/k/${slug}`);
    await tp.getByRole("checkbox").first().click();
    await tp.getByLabel("Tên của bạn").fill("Tuấn");
    await tp.getByRole("button", { name: "Vào kèo" }).click();
    await expect(tp.getByText(/Bạn đang vote với tên\s*Tuấn/)).toBeVisible();

    // Kèo đang vote: chưa có lối tắt.
    await hp.goto(`/k/${slug}`);
    await expect(hp.getByRole("link", { name: "Tạo kèo mới với nhóm này" })).toHaveCount(0);
    await hp.getByRole("link", { name: "Chốt kèo" }).click();
    await hp.getByRole("button", { name: "Chốt kèo" }).click();
    await expect(hp.getByText("Chốt kèo rồi! Cả nhóm đã thấy thẻ này.")).toBeVisible();

    await hp.getByRole("link", { name: "Tạo kèo mới với nhóm này" }).click();
    await hp.waitForURL(new RegExp(`/tao\\?tu=${slug}$`));
    await expect(hp.getByLabel("Tên của bạn")).toHaveValue("Hùng");
    await expect(hp.getByText("Rủ lại nhóm cũ: Tuấn")).toBeVisible();
    await expectNoSeriousA11y(hp, hp.getByText("Rủ lại nhóm cũ: Tuấn"));
    const slug2 = await createTrip(hp, "Đà Lạt");

    // Tuấn mở link kèo mới, chạm vote → ô tên điền sẵn "Tuấn", sửa được.
    await tp.goto(`/k/${slug2}`);
    await tp.getByRole("checkbox").first().click();
    await expect(tp.getByLabel("Tên của bạn")).toHaveValue("Tuấn");
    await expect(tp.getByText("Gợi ý từ máy này, sửa nếu không phải bạn.")).toBeVisible();
    await tp.getByRole("button", { name: "Vào kèo" }).click();
    await expect(tp.getByText(/Bạn đang vote với tên\s*Tuấn/)).toBeVisible();

    // Người lạ (không phải thành viên kèo cũ) mở /tao?tu= → không lộ tên nhóm, ô tên trống.
    const stranger = await newDevice(browser);
    const sp = await stranger.newPage();
    await sp.goto(`/tao?tu=${slug}`);
    await expect(sp.getByRole("button", { name: "Tạo kèo" })).toBeVisible();
    await expect(sp.getByText(/Rủ lại nhóm cũ/)).toHaveCount(0);
    await expect(sp.getByLabel("Tên của bạn")).toHaveValue("");

    for (const c of [hung, tuan, stranger]) await c.close();
  });
});
