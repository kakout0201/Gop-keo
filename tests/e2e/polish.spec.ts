import { expect as baseExpect, test, type Page } from "@playwright/test";
import { clearVotes, expectNoSeriousA11y, newDevice, voteAndSave } from "./helpers";

// Gói "Hoàn thiện UX trước ra mắt" PR 2: gộp chạm vote, mẫu tin mời, chip "Ai đã trả?".
const expect = baseExpect.configure({ timeout: 15_000 });

async function createTrip(page: Page): Promise<string> {
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("radio", { name: "Đi trong ngày" }).check();
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: /^Ngày 21\// }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  return page.url().split("/k/")[1].split("/")[0];
}

test.describe("@polish hoàn thiện UX", () => {
  test("AC-04.12: chạm liên tiếp chỉ gửi 1 lần trạng thái cuối, không toast; rời trang ngay vẫn lưu", async ({
    browser,
  }) => {
    const page = await (await newDevice(browser)).newPage();
    const main = page.locator("main:visible");
    const slug = await createTrip(page);
    await clearVotes(page, slug);
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST") posts += 1;
    });
    const [first, second] = [main.getByRole("checkbox").first(), main.getByRole("checkbox").nth(1)];
    await expect(first).toBeEnabled();

    // 3 chạm trong cùng một nhịp: bật → tắt → bật.
    await voteAndSave(page, () =>
      first.evaluate(async (el: HTMLElement) => {
        for (let i = 0; i < 3; i += 1) {
          el.click();
          await new Promise((r) => setTimeout(r, 30));
        }
      }),
    );
    await expect(first).toHaveAttribute("aria-checked", "true");
    expect(posts).toBe(1);
    await expect(page.getByText(/Đã lưu lựa chọn của .+!/)).toHaveCount(0);

    // Chạm rồi sang trang khác trước khi hết 250ms.
    await voteAndSave(page, () =>
      page.evaluate(() => {
        const root = [...document.querySelectorAll("main")].find((m) => m.offsetParent !== null)!;
        root.querySelectorAll<HTMLElement>("[role=checkbox]")[1].click();
        document.querySelector<HTMLElement>("a[href$='/chot']")!.click();
      }),
    );
    await page.waitForURL(/\/chot$/);
    await page.goto(`/k/${slug}`);
    await expect(first).toHaveAttribute("aria-checked", "true");
    await expect(second).toHaveAttribute("aria-checked", "true");
  });

  test("AC-04.12: ẩn app trước 250ms vẫn gửi; hai lần chạm đều mất mạng → ô về đúng server; đang lưu thì khóa 'đổi'", async ({
    browser,
  }) => {
    const context = await newDevice(browser);
    // Bộ đếm 250ms không bao giờ chạy: chỉ sự kiện ẩn app mới gửi được phiếu.
    await context.addInitScript(() => {
      const real = window.setTimeout.bind(window);
      const w = window as unknown as { freeze: boolean; setTimeout: unknown };
      w.setTimeout = (fn: () => void, ms?: number) => (w.freeze && ms === 250 ? 0 : real(fn, ms));
    });
    const page = await context.newPage();
    const main = page.locator("main:visible");
    const slug = await createTrip(page);
    await clearVotes(page, slug);
    const [first, second] = [main.getByRole("checkbox").first(), main.getByRole("checkbox").nth(1)];
    const change = main.getByRole("button", { name: "Không phải bạn?" });
    await expect(first).toBeEnabled();

    await page.evaluate(() => ((window as unknown as { freeze: boolean }).freeze = true));
    await first.click();
    await expect(first).toHaveAttribute("aria-checked", "true");
    await expect(change).toBeDisabled();
    await voteAndSave(page, () =>
      page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
        Reflect.deleteProperty(document, "visibilityState");
        (window as unknown as { freeze: boolean }).freeze = false;
      }),
    );
    await expect(change).toBeEnabled();

    // Bật (đang gửi) rồi tắt, cả hai đều lỗi mạng: server chưa có phiếu nên ô phải trống.
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/*", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await gate;
      await route.abort();
    });
    const sent = page.waitForRequest((r) => r.method() === "POST");
    await second.click();
    await sent;
    await second.click();
    await expect(second).toHaveAttribute("aria-checked", "false");
    release();
    await expect(page.getByText("Mất kết nối, chưa lưu được. Bạn thử lại nhé.")).toBeVisible();
    await expect(change).toBeEnabled(); // cả hai lần gửi đã xong
    await expect(second).toHaveAttribute("aria-checked", "false");
    await expect(first).toHaveAttribute("aria-checked", "true");
  });

  test("AC-02.4: 3 mẫu tin mời, sửa được, copy đúng chữ đã sửa", async ({ browser }) => {
    const context = await newDevice(browser);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    // Máy không có bảng chia sẻ của hệ thống (Chrome trên Windows thì có).
    await context.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, "share", { value: undefined }),
    );
    const page = await context.newPage();
    const slug = await createTrip(page);
    const text = page.getByLabel("Tin mời (sửa được)");
    await page.getByRole("radio", { name: "Lịch sự" }).click();
    await expect(text).toHaveValue(/^Hùng mời cả nhóm chọn ngày cho kèo Vũng Tàu 2N1Đ\./);
    await expect(text).not.toHaveValue(/\b(nè|nha)\b/);
    await page.getByRole("radio", { name: "Ngắn gọn" }).click();
    await expect(text).toHaveValue(new RegExp(`^Kèo Vũng Tàu 2N1Đ, .*/k/${slug}$`));
    const mine = `Cả nhà vote giúp mình: ${new URL(page.url()).origin}/k/${slug}`;
    await text.fill(mine);
    await page.getByRole("button", { name: "Copy tin mời gửi Zalo" }).click();
    await expect(page.getByText("Đã copy tin mời. Mở Zalo và dán vào nhóm.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(mine);
    await expectNoSeriousA11y(page, text);
  });

  test("AC-02.2: máy có bảng chia sẻ → nút 'Gửi vào Zalo' gửi đúng tin đang soạn", async ({
    browser,
  }) => {
    const context = await newDevice(browser);
    await context.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, "share", {
        value: async (d: ShareData) => void ((window as never as { sent: string }).sent = d.text!),
      }),
    );
    const page = await context.newPage();
    const slug = await createTrip(page);
    const mine = `Vote nha ${new URL(page.url()).origin}/k/${slug}`;
    await page.getByLabel("Tin mời (sửa được)").fill(mine);
    await page.getByRole("button", { name: "Gửi vào Zalo" }).click();
    expect(await page.evaluate(() => (window as never as { sent: string }).sent)).toBe(mine);
  });
});
