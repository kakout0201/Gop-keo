import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11y, newDevice } from "./helpers";

// Slice 08 — "Tạo kèo mới với nhóm này" (AC-26.1..26.4): kèo đã chốt có lối tắt; /tao?tu= điền sẵn tên và nêu nhóm
// cũ, bỏ được người không đi; người còn lại có tên sẵn ở kèo mới. Không sao chép số TK, không gắn máy thay ai.

async function createTrip(page: Page, title: string, closed = false): Promise<string> {
  await expect(page.getByRole("button", { name: "Tạo chuyến đi" })).toBeVisible();
  await page.getByLabel("Tên chuyến đi").fill(title);
  const nameBox = page.getByLabel("Tên của bạn");
  if ((await nameBox.inputValue()) === "") await nameBox.fill("Hùng");
  if (closed) await page.getByRole("radio", { name: "Đã chốt ngày đi rồi" }).check();
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/k\/[A-Za-z0-9]{16}\/chia-se$/);
  return page.url().split("/k/")[1].split("/")[0];
}

test.describe("@slice08 tạo kèo mới với nhóm này", () => {
  test("kèo đã chốt → lối tắt → /tao điền sẵn Hùng, có chip nhóm cũ; Tuấn có sẵn trong kèo mới, Linh bị bỏ thì không", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const hung = await newDevice(browser);
    const hp = await hung.newPage();
    await hp.goto("/tao");
    const slug = await createTrip(hp, "Vũng Tàu 2N1Đ");

    const join = async (name: string) => {
      const context = await newDevice(browser);
      const p = await context.newPage();
      await p.goto(`/k/${slug}`);
      await p.getByRole("checkbox").first().click();
      await p.getByLabel("Tên của bạn").fill(name);
      await p.getByRole("button", { name: "Vào kèo" }).click();
      await expect(p.getByText(new RegExp(`Bạn là\\s*${name}`))).toBeVisible();
      return p;
    };
    const tp = await join("Tuấn");
    const lp = await join("Linh");

    // Kèo đang vote: chưa có lối tắt.
    await hp.goto(`/k/${slug}`);
    await expect(hp.getByRole("link", { name: "Tạo kèo mới với nhóm này" })).toHaveCount(0);
    await hp.getByRole("link", { name: "Chốt kèo" }).click();
    await hp.getByRole("button", { name: "Chốt kèo" }).click();
    await expect(hp.getByText("Chốt kèo rồi! Cả nhóm mở link là thấy.")).toBeVisible();

    await hp.getByRole("link", { name: "Tạo kèo mới với nhóm này" }).click();
    await hp.waitForURL(new RegExp(`/tao\\?tu=${slug}$`));
    await expect(hp.getByLabel("Tên của bạn")).toHaveValue("Hùng");
    const group = hp.locator("main:visible").getByRole("group", { name: "Rủ lại nhóm cũ" });
    await expect(group.getByRole("checkbox", { name: "Tuấn" })).toBeChecked();
    await expect(group.getByRole("checkbox", { name: "Linh" })).toBeChecked();
    await expectNoSeriousA11y(hp, group);
    await group.getByRole("checkbox", { name: "Linh" }).uncheck();
    const slug2 = await createTrip(hp, "Đà Lạt", true);

    // Chia tiền được ngay cho Tuấn dù Tuấn chưa mở link.
    await hp.goto(`/k/${slug2}/chi-tieu/them`);
    const split = hp.locator("main:visible").getByRole("group", { name: "Chia cho ai?" });
    await expect(split.getByRole("checkbox", { name: "Tuấn" })).toBeChecked();
    await expect(split.getByRole("checkbox")).toHaveCount(2);

    // Tuấn mở link: chạm tên mình là vào, không phải gõ, không bị hỏi "máy khác".
    await tp.goto(`/k/${slug2}`);
    await tp.getByRole("button", { name: "Chọn tên của bạn" }).click();
    await tp.getByRole("dialog").getByRole("button", { name: /Tuấn/ }).click();
    await expect(tp.getByText(/Bạn là\s*Tuấn/)).toBeVisible();

    // Linh không được chép: ô tên điền sẵn theo máy, sửa được (AC-26.5).
    await lp.goto(`/k/${slug2}`);
    await lp.getByRole("button", { name: "Chọn tên của bạn" }).click();
    await expect(lp.getByLabel("Tên của bạn")).toHaveValue("Linh");
    await expect(lp.getByText("Gợi ý từ máy này, sửa nếu không phải bạn.")).toBeVisible();

    // Người lạ (không phải thành viên kèo cũ) mở /tao?tu= → không lộ tên nhóm, ô tên trống.
    const stranger = await newDevice(browser);
    const sp = await stranger.newPage();
    await sp.goto(`/tao?tu=${slug}`);
    await expect(sp.getByRole("button", { name: "Tạo chuyến đi" })).toBeVisible();
    await expect(sp.getByText(/Rủ lại nhóm cũ/)).toHaveCount(0);
    await expect(sp.getByLabel("Tên của bạn")).toHaveValue("");

    // /tao mở thẳng: máy của Tuấn đã có tên thì điền sẵn (AC-01.11).
    await tp.goto("/tao");
    await expect(tp.getByLabel("Tên của bạn")).toHaveValue("Tuấn");
    await expect(tp.getByText("Sửa nếu không phải bạn")).toBeVisible();
  });
});
