import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { expectOneLine, newDevice } from "./helpers";

// Bước 17 — ca biên chung (06-acceptance AC-G.2, AC-G.4, AC-G.5, AC-G.7; 05-test-plan §5 thử XSS).
// Một kèo đủ dữ liệu: Hùng, người tên là chuỗi HTML, Khoa (tên dài 30 chữ liền); Homestay 2.610.000 chia 3; Hùng nhập TK.

const expect = baseExpect.configure({ timeout: 15_000 });

type Device = { context: BrowserContext; page: Page };

async function device(browser: Browser): Promise<Device> {
  const context = await newDevice(browser);
  return { context, page: await context.newPage() };
}

async function createTripAsHung(browser: Browser): Promise<Device & { slug: string }> {
  const d = await device(browser);
  await d.page.goto("/tao");
  await d.page.getByLabel("Tên kèo").fill("W".repeat(60)); // không dấu cách: phải tự xuống dòng
  await d.page.getByLabel("Tên của bạn").fill("Hùng");
  await d.page.getByRole("button", { name: "Tháng sau" }).click();
  await d.page.getByRole("button", { name: /^Ngày 14\// }).click();
  await d.page.getByRole("button", { name: /^Ngày 15\// }).click();
  await d.page.getByRole("button", { name: "Tạo kèo" }).click();
  await d.page.waitForURL(/\/k\/[A-Za-z0-9]{16}\/chia-se$/);
  return { ...d, slug: d.page.url().split("/k/")[1].split("/")[0] };
}

async function joinAs(browser: Browser, slug: string, name: string): Promise<Device> {
  const d = await device(browser);
  await d.page.goto(`/k/${slug}`);
  await d.page.getByRole("checkbox").first().click();
  await d.page.getByLabel("Tên của bạn").fill(name);
  await d.page.getByRole("button", { name: "Vào kèo" }).click();
  await expect(
    d.page.getByText(
      new RegExp(`Bạn đang vote với tên\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
    ),
  ).toBeVisible();
  return d;
}

// Hùng ghi Homestay chia cả nhóm, rồi chốt kèo (S6 chỉ có thẻ nợ khi đã chốt).
async function homestayAndClose(hung: Device, slug: string) {
  await hung.page.goto(`/k/${slug}/chi-tieu/them`);
  await hung.page.getByLabel("Số tiền").fill("2610000");
  await hung.page.getByLabel("Cho việc gì").fill("Homestay");
  await hung.page.getByRole("button", { name: "Lưu khoản chi" }).click();
  await hung.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
  await hung.page.goto(`/k/${slug}/chot`);
  await hung.page.getByRole("button", { name: "Chốt kèo" }).click();
  await expect(hung.page.getByText("Chốt kèo rồi! Cả nhóm đã thấy thẻ này.")).toBeVisible();
}

async function saveAccount(page: Page, slug: string, accountNumber: string) {
  await page.goto(`/k/${slug}/tra-tien/tai-khoan`);
  await page.getByRole("radio", { name: "Vietcombank" }).click();
  await page.getByLabel("Số tài khoản").fill(accountNumber);
  await page.getByLabel("Tên chủ tài khoản").fill("Nguyễn Văn Hùng");
  await page.getByLabel("Tên chủ tài khoản").blur();
  await page.getByRole("button", { name: "Lưu tài khoản" }).click();
  await page.waitForURL(new RegExp(`/k/${slug}/tra-tien$`));
}

// Tên dài nhất, không dấu cách: từng đẩy rộng trang, điện thoại thu nhỏ cả trang và chạm lệch chỗ.
const LONG = "M".repeat(30);
const XSS = "<img src=x onerror=alert(1)>";

test.describe("@qa ca biên chung", () => {
  test("XSS ở tên, không tràn ngang, màn tiền không 'nè/nha', không 'Đổi vai', không hỏi đăng ký", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const hung = await createTripAsHung(browser);
    const { slug } = hung;
    const dialogs: string[] = [];
    const xss = await joinAs(browser, slug, XSS);
    const khoa = await joinAs(browser, slug, LONG);
    for (const d of [hung, xss, khoa]) d.page.on("dialog", (dlg) => dialogs.push(dlg.message()));
    await homestayAndClose(hung, slug);
    await saveAccount(hung.page, slug, "000011112222");

    const pages: { device: Device; path: string; money: boolean }[] = [
      { device: khoa, path: "", money: false },
      { device: khoa, path: "/chi-tieu", money: true },
      { device: khoa, path: "/chi-tieu/them", money: true },
      { device: khoa, path: "/tra-tien", money: true },
      { device: hung, path: "/tra-tien", money: true },
      { device: hung, path: "/tra-tien/nhac", money: true },
      { device: hung, path: "/tra-tien/tai-khoan", money: true },
      { device: hung, path: "/chia-se", money: false },
    ];
    for (const { device, path, money } of pages) {
      const page = device.page;
      await page.goto(`/k/${slug}${path}`);
      await expect(page.locator("main")).toBeVisible();
      await expect(page.getByRole("status", { name: "Đang tải kèo" })).toHaveCount(0);
      await page.waitForLoadState("load");
      // AC-G.2: không cuộn ngang.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `tràn ngang ở ${path || "/"}`).toBeLessThanOrEqual(0);
      const text = await page.locator("body").innerText();
      // AC-G.4, AC-G.5, AC-G.7.
      if (money) expect(text, `nè/nha ở ${path}`).not.toMatch(/(^|[^\p{L}])(nè|nha)([^\p{L}]|$)/iu);
      expect(text).not.toMatch(/Đổi vai|mật khẩu của bạn|số điện thoại|Đăng ký/);
    }

    // AC-G.2 ở tab "Nhắn riêng từng người" và màn "đã copy": link kèo dài phải tự xuống dòng.
    const noOverflow = async (where: string) =>
      expect(
        await hung.page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        `tràn ngang ở ${where}`,
      ).toBeLessThanOrEqual(0);
    await hung.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await hung.page.goto(`/k/${slug}/tra-tien/nhac`);
    await hung.page.getByRole("button", { name: "Copy tin nhắc" }).click();
    await expect(hung.page.getByText("Nội dung đã copy")).toBeVisible();
    await noOverflow("tin nhắc đã copy");
    await hung.page.goto(`/k/${slug}/tra-tien/nhac`);
    await hung.page.getByRole("radio", { name: "Nhắn riêng từng người" }).click();
    await expect(hung.page.getByRole("button", { name: `Copy tin cho ${LONG}` })).toBeVisible();
    await noOverflow("nhắn riêng từng người");

    // S11: nhãn ngắn cạnh tên ngân hàng và tên người dài vẫn nằm trên một dòng.
    const s11 = hung.page.locator("main:visible");
    await hung.page.goto(`/k/${slug}/tra-tien`);
    await expectOneLine(s11.getByRole("link", { name: "Sửa", exact: true }));
    const longRow = s11.getByRole("listitem").filter({ hasText: LONG });
    await longRow.getByRole("button", { name: "Đã nhận" }).click();
    await s11
      .getByRole("dialog", { name: "Đánh dấu đã nhận?" })
      .getByRole("button", { name: "Đã nhận" })
      .click();
    await expectOneLine(longRow.getByText("✓ Đã nhận"));
    await expectOneLine(longRow.getByRole("button", { name: "Hoàn tác" }));

    // XSS: tên hiện đúng chữ, không có <img> được chèn, không có hộp alert.
    await khoa.page.goto(`/k/${slug}/chi-tieu`);
    await expect(khoa.page.getByText(XSS).first()).toBeVisible();
    await expect(khoa.page.locator('img[src="x"]')).toHaveCount(0);
    expect(dialogs).toEqual([]);
  });
});
