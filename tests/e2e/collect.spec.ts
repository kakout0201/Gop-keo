import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { closeTrip, expectNoSeriousA11y, newDevice } from "./helpers";

// Slice 06 — người được nợ (05-test-plan §4 mục 4, 7, 10; 06-acceptance AC-15, AC-16, AC-19, AC-21, AC-G.1).
// Nhóm nhỏ 3 người để chạy nhanh: Hùng trả Homestay 2.610.000 ₫ chia 3 → Khoa và Tuấn mỗi người nợ Hùng 870.000 ₫.
// Số TK giả 000011112222 (CLAUDE.md). Mỗi máy là một browser context với IP riêng (newDevice).
// Phần dựng dữ liệu chép từ pay.spec.ts để hai file chạy độc lập.

const expect = baseExpect.configure({ timeout: 15_000 });

type Device = { context: BrowserContext; page: Page };

async function device(browser: Browser): Promise<Device> {
  const context = await newDevice(browser);
  return { context, page: await context.newPage() };
}

async function createTripAsHung(browser: Browser): Promise<Device & { slug: string }> {
  const d = await device(browser);
  await d.page.goto("/tao");
  await d.page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await d.page.getByLabel("Tên của bạn").fill("Hùng");
  await d.page.getByRole("button", { name: "Tháng sau" }).click();
  await d.page.getByRole("button", { name: /^Ngày 14\// }).click();
  await d.page.getByRole("button", { name: /^Ngày 15\// }).click();
  await d.page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await d.page.waitForURL(/\/k\/[A-Za-z0-9]{16}\/chia-se$/);
  return { ...d, slug: d.page.url().split("/k/")[1].split("/")[0] };
}

async function joinAs(browser: Browser, slug: string, name: string): Promise<Device> {
  const d = await device(browser);
  await d.page.goto(`/k/${slug}`);
  await d.page.getByRole("checkbox").first().click();
  await d.page.getByLabel("Tên của bạn").fill(name);
  await d.page.getByRole("button", { name: "Vào kèo" }).click();
  await expect(d.page.getByText(new RegExp(`Bạn là\\s*${name}`))).toBeVisible();
  return d;
}

// Hùng chốt kèo rồi ghi Homestay chia cả nhóm (chưa chốt thì chưa ghi được khoản chi, R2).
async function closeAndAddHomestay(hung: Device, slug: string) {
  await closeTrip(hung.page, slug);
  await hung.page.goto(`/k/${slug}/chi-tieu/them`);
  await hung.page.getByLabel("Số tiền").fill("2610000");
  await hung.page.getByLabel("Cho việc gì").fill("Homestay");
  await hung.page.getByRole("button", { name: "Lưu khoản chi" }).click();
  await hung.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
}

async function saveAccount(page: Page, slug: string, accountNumber: string) {
  await page.goto(`/k/${slug}/tra-tien/tai-khoan`);
  await page.getByRole("radio", { name: "MB Bank" }).click();
  await page.getByLabel("Số tài khoản").fill(accountNumber);
  await page.getByLabel("Tên chủ tài khoản").fill("Nguyễn Văn Hùng");
  await page.getByLabel("Tên chủ tài khoản").blur();
  await page.getByRole("button", { name: "Lưu tài khoản" }).click();
  await page.waitForURL(new RegExp(`/k/${slug}/tra-tien$`));
}

const debtCard = (page: Page) => page.getByRole("region", { name: "Trả tiền cho Hùng" });
const tabDot = (page: Page, tab: string) =>
  page
    .getByRole("navigation", { name: "Trang kèo" })
    .getByRole("link", { name: new RegExp(tab) })
    .getByLabel("có việc cần làm");
const unpaid = (page: Page) => page.getByRole("region", { name: /^Chưa trả bạn/ });
const paidList = (page: Page) => page.getByRole("region", { name: /^Đã trả bạn/ });

async function setup(browser: Browser) {
  const hung = await createTripAsHung(browser);
  const { slug } = hung;
  const tuan = await joinAs(browser, slug, "Tuấn");
  const khoa = await joinAs(browser, slug, "Khoa");
  await closeAndAddHomestay(hung, slug);
  await saveAccount(hung.page, slug, "000011112222");
  return { hung, tuan, khoa, slug };
}

test.describe("@slice06 người được nợ", () => {
  test("AC-14.6, AC-21.5, AC-22.4: đã chuyển rồi có khoản mới → ghi rõ số đã chuyển và số còn thiếu", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const { hung, tuan, khoa, slug } = await setup(browser);
    await khoa.page.goto(`/k/${slug}/tra-tien`);
    await debtCard(khoa.page)
      .getByRole("button", { name: /Mình đã chuyển/ })
      .click();
    await expect(khoa.page.getByText(/Đã ghi nhận bạn chuyển cho\s*Hùng/)).toBeVisible();
    // Khoản mới do Tuấn trả: nhiều người ứng tiền, Khoa thiếu thêm 50.000 ₫.
    await tuan.page.goto(`/k/${slug}/chi-tieu/them`);
    await tuan.page.getByLabel("Số tiền").fill("150000");
    await tuan.page.getByLabel("Cho việc gì").fill("Taxi");
    await tuan.page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await tuan.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));

    await khoa.page.goto(`/k/${slug}/tra-tien`);
    const card = debtCard(khoa.page);
    await expect(card.getByText("Đã chuyển 870.000 ₫ trước đó · còn thiếu")).toBeVisible();
    await expect(card.getByText("Chưa chuyển đủ")).toBeVisible();
    await expect(card.getByRole("button", { name: /Mình đã chuyển 50\.000\s₫/ })).toBeVisible();
    await expect(
      khoa.page.getByText(/chuyển ít lần nhất\. Số này đã trừ phần bạn đã chuyển\./),
    ).toBeVisible();
    await khoa.page.getByRole("button", { name: "Xem chi tiết" }).click();
    const why = khoa.page.getByRole("dialog", { name: "Vì sao bạn chuyển số này?" });
    await expect(
      why.getByText("Chuyển cho Hùng 920.000 ₫ − đã chuyển 870.000 ₫ = còn 50.000 ₫"),
    ).toBeVisible();
    await expectNoSeriousA11y(khoa.page, why);

    await hung.page.goto(`/k/${slug}/tra-tien`);
    const dispute = unpaid(hung.page).getByRole("button", {
      name: /^Chưa nhận được 870\.000\s₫ lần trước$/,
    });
    await expect(dispute).toBeVisible();
    for (const { page } of [khoa, hung])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        page.viewportSize()!.width,
      );
    await dispute.click();
    await expect(
      hung.page.getByText("Bạn chưa thấy 870.000 ₫ từ Khoa trong tài khoản?"),
    ).toBeVisible();
    await hung.page.getByRole("button", { name: "Thôi" }).click();

    // Lần do Hùng tự ghi "Đã nhận" cũng nói rõ số tiền.
    const row = unpaid(hung.page).getByRole("listitem").filter({ hasText: "Khoa" });
    await row.getByRole("button", { name: "Đã nhận" }).click();
    await hung.page.getByRole("dialog").getByRole("button", { name: "Đã nhận" }).click();
    await expect(paidList(hung.page).getByText("Khoa")).toBeVisible();
    await tuan.page.goto(`/k/${slug}/chi-tieu/them`);
    await tuan.page.getByLabel("Số tiền").fill("30000");
    await tuan.page.getByLabel("Cho việc gì").fill("Nước");
    await tuan.page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await tuan.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
    await hung.page.reload();
    await expect(row.getByText(/^Hùng đánh dấu đã nhận 50\.000\s₫ lần trước$/)).toBeVisible();
  });

  test("E2E 10 + 7: Khoa đánh dấu → Hùng 'Chưa nhận được' → Khoa thấy lý do; chấm đỏ không ở tab đang mở", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const { hung, khoa, slug } = await setup(browser);

    // E2E 7 (AC-G.1): Khoa còn nợ → chấm đỏ ở tab Trả tiền khi đang ở tab Kèo, không có khi đang ở Trả tiền.
    await khoa.page.goto(`/k/${slug}`);
    await expect(tabDot(khoa.page, "Trả tiền")).toHaveCount(1);
    await khoa.page.goto(`/k/${slug}/tra-tien`);
    await expect(debtCard(khoa.page)).toBeVisible();
    await expect(tabDot(khoa.page, "Trả tiền")).toHaveCount(0);

    await debtCard(khoa.page)
      .getByRole("button", { name: /Mình đã chuyển/ })
      .click();
    await expect(khoa.page.getByText(/Đã ghi nhận bạn chuyển cho\s*Hùng/)).toBeVisible();

    // AC-15.1: S11 của Hùng.
    await hung.page.goto(`/k/${slug}/tra-tien`);
    await expect(hung.page.getByText(/Tổng bạn được nhận lại\s*1\.740\.000\s₫/)).toBeVisible();
    await expect(paidList(hung.page).getByText("Khoa")).toBeVisible();
    await expect(unpaid(hung.page).getByText("Tuấn")).toBeVisible();
    await expect(
      hung.page.getByText(
        '"Đã chuyển" do người trả tự đánh dấu. Bạn nên kiểm tra lại trong app ngân hàng.',
      ),
    ).toBeVisible();
    await expect(hung.page.getByText("Xong 1/2 lần chuyển")).toBeVisible();
    await expectNoSeriousA11y(
      hung.page,
      hung.page.getByRole("link", { name: "Nhắc 1 người chưa trả" }),
    );

    // AC-21.1: "Chưa nhận được".
    await paidList(hung.page).getByRole("button", { name: "Chưa nhận được" }).click();
    const dialog = hung.page.getByRole("dialog", { name: "Chưa nhận được?" });
    await expect(
      dialog.getByText("Bạn chưa thấy 870.000 ₫ từ Khoa trong tài khoản?"),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Chưa nhận được" }).click();
    await expect(hung.page.getByRole("heading", { name: "Chưa trả bạn (2)" })).toBeVisible();
    await expect(hung.page.getByText("Chưa ai trả")).toBeVisible();

    // AC-21.2: Khoa thấy lại "Chưa chuyển" và lý do, đánh dấu lại được.
    await khoa.page.goto(`/k/${slug}/tra-tien`);
    await expect(debtCard(khoa.page).getByText("Chưa chuyển")).toBeVisible();
    await expect(
      debtCard(khoa.page).getByText(
        /^Hùng báo chưa nhận được khoản bạn đánh dấu lúc \d{2}:\d{2}\. Kiểm tra lại trong app ngân hàng rồi hỏi Hùng trong Zalo\.$/,
      ),
    ).toBeVisible();
    await expect(debtCard(khoa.page).getByRole("button", { name: /Mình đã chuyển/ })).toBeEnabled();
  });

  test("E2E 4 + AC-19.1: tin nhắc cả nhóm / nhắn riêng, copy; Hùng 'Đã nhận' của Tuấn và hoàn tác", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const { hung, slug } = await setup(browser);
    await hung.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const clipboard = () => hung.page.evaluate(() => navigator.clipboard.readText());

    await hung.page.goto(`/k/${slug}/tra-tien`);
    await hung.page.getByRole("link", { name: "Nhắc 2 người chưa trả" }).click();
    await hung.page.waitForURL(new RegExp(`/k/${slug}/tra-tien/nhac$`));

    // AC-16.1: Gửi cả nhóm, Nhẹ nhàng.
    const text = hung.page.getByLabel("Tin gửi vào nhóm (sửa được)");
    const link = new URL(`/k/${slug}/tra-tien`, hung.page.url()).toString();
    await expect(text).toHaveValue(
      `Nhắc nhẹ kèo Vũng Tàu 2N1Đ: Tuấn còn 870.000\u00a0₫, Khoa còn 870.000\u00a0₫, chuyển cho Hùng giúp mình nhé. Mở link để quét mã QR, số tiền đã điền sẵn: ${link}`,
    );
    await expectNoSeriousA11y(hung.page, hung.page.getByRole("button", { name: "Copy tin nhắc" }));

    // AC-16.2: bỏ Tuấn → chỉ còn Khoa.
    await hung.page.getByRole("checkbox", { name: /Tuấn/ }).click();
    await expect(text).not.toHaveValue(/Tuấn/);
    // AC-16.3: Ngắn gọn, không "nè/nha".
    await hung.page.getByRole("radio", { name: "Ngắn gọn" }).click();
    await expect(text).toHaveValue(
      /^Kèo Vũng Tàu 2N1Đ, còn chờ chuyển cho Hùng: Khoa 870\.000\u00a0₫\./,
    );
    await expect(text).not.toHaveValue(/\b(nè|nha)\b/);

    // AC-16.4: sửa rồi copy → clipboard đúng chữ đã sửa, P16.
    await text.fill("Khoa ơi chuyển giúp mình nhé " + link);
    await hung.page.getByRole("button", { name: "Copy tin nhắc" }).click();
    await expect(hung.page.getByText("✓ Đã copy. Mở Zalo và dán vào nhóm.")).toBeVisible();
    await expect.poll(clipboard).toBe("Khoa ơi chuyển giúp mình nhé " + link);

    // AC-16.8: bấm "Xong" rồi mở lại (không tải lại trang) → màn soạn tin, không phải màn "đã copy" cũ.
    await hung.page.getByRole("link", { name: "Xong" }).click();
    await hung.page.getByRole("link", { name: "Nhắc 2 người chưa trả" }).click();
    await expect(
      hung.page.locator("main:visible").getByRole("heading", { name: "Xem trước tin nhắc" }),
    ).toBeVisible();
    await expect(text).toHaveValue(/^Nhắc nhẹ kèo|^Kèo Vũng Tàu/); // tin soạn mới, không phải chữ đã sửa lần trước
    await expect(hung.page).toHaveTitle("Nhắc trả tiền · Góp Kèo");

    // AC-16.5: nhắn riêng.
    await hung.page.goto(`/k/${slug}/tra-tien/nhac`);
    await hung.page.getByRole("radio", { name: "Nhắn riêng từng người" }).click();
    await hung.page.getByRole("button", { name: "Copy tin cho Tuấn" }).click();
    await expect(
      hung.page.getByRole("button", { name: "✓ Đã copy tin cho Tuấn · dán vào Zalo" }),
    ).toBeVisible();
    await expect
      .poll(clipboard)
      .toMatch(/^Tuấn ơi, kèo Vũng Tàu 2N1Đ bạn còn 870\.000\u00a0₫ chuyển cho Hùng/);

    // AC-19.1: "Đã nhận" của Tuấn.
    await hung.page.goto(`/k/${slug}/tra-tien`);
    const tuanRow = unpaid(hung.page).getByRole("listitem").filter({ hasText: "Tuấn" });
    await tuanRow.getByRole("button", { name: "Đã nhận" }).click();
    await hung.page
      .getByRole("dialog", { name: "Đánh dấu đã nhận?" })
      .getByRole("button", { name: "Đã nhận" })
      .click();
    const tuanPaid = paidList(hung.page).getByRole("listitem").filter({ hasText: "Tuấn" });
    await expect(tuanPaid.getByText("✓ Đã nhận")).toBeVisible();
    // AC-15.1: không ai tự đánh dấu "Đã chuyển" thì không có câu nhắc kiểm tra.
    await expect(hung.page.getByText(/do người trả tự đánh dấu/)).toHaveCount(0);
    await expect(tuanPaid.getByRole("button", { name: "Chưa nhận được" })).toHaveCount(0);
    await tuanPaid.getByRole("button", { name: "Hoàn tác" }).click();
    await hung.page
      .getByRole("dialog", { name: "Hoàn tác?" })
      .getByRole("button", { name: "Hoàn tác" })
      .click();
    await expect(hung.page.getByRole("heading", { name: "Chưa trả bạn (2)" })).toBeVisible();
  });
});
