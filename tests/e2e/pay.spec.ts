import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { closeTrip, expectNoSeriousA11y, fakeShareSheet, newDevice, sharedFiles } from "./helpers";

// Slice 05 — trả tiền (05-test-plan §4 mục 3, 8, 9; 06-acceptance AC-12, AC-13, AC-14, AC-22, AC-23).
// Nhóm nhỏ 3 người để chạy nhanh: Hùng trả Homestay 2.610.000 ₫ chia 3 → Khoa và Tuấn mỗi người nợ Hùng 870.000 ₫.
// Số TK giả 000011112222 (CLAUDE.md). Mỗi máy là một browser context với IP riêng (newDevice).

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

test.describe("@slice05 trả tiền", () => {
  test("E2E 3 + 8: Hùng nhập TK → Khoa (máy mới) xem nợ → QR, copy, lưu ảnh, gộp nợ → đã chuyển → hoàn tác", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const hung = await createTripAsHung(browser);
    const { slug } = hung;
    await joinAs(browser, slug, "Tuấn");
    // Khoa vào kèo rồi bấm "đổi": tên Khoa không còn máy nào, máy mới chọn tên không bị hỏi lại.
    const khoaOld = await joinAs(browser, slug, "Khoa");
    await khoaOld.page.getByRole("button", { name: "Không phải bạn?" }).click();
    await expect(khoaOld.page.getByText(/Bạn là\s*Khoa/)).toHaveCount(0);
    await closeAndAddHomestay(hung, slug);

    // Hùng được nợ mà chưa nhập TK: thẻ mời nhập ở tab Trả tiền (Q9).
    await hung.page.goto(`/k/${slug}/tra-tien`);
    await expect(hung.page.getByText(/Tổng bạn được nhận lại\s*1\.740\.000\s₫/)).toBeVisible();
    // AC-16.6: chưa có tài khoản mà bấm nhắc thì vẫn quay lại được (màn này không có thanh tab).
    await hung.page.goto(`/k/${slug}/tra-tien/nhac`);
    await hung.page.getByRole("link", { name: "Quay lại" }).click();
    await hung.page.waitForURL(new RegExp(`/k/${slug}/tra-tien$`));
    await hung.page
      .locator("main:visible")
      .getByRole("link", { name: "Nhập tài khoản nhận tiền" })
      .click();
    await hung.page.waitForURL(new RegExp(`/k/${slug}/tra-tien/tai-khoan$`));

    // AC-12.1, AC-12.2: S9 tự đổi tên sang IN HOA không dấu, có QR xem trước và câu ai thấy số TK.
    await hung.page.getByRole("radio", { name: "MB Bank" }).click();
    await hung.page.getByLabel("Số tài khoản").fill("0000 1111 2222");
    await hung.page.getByLabel("Tên chủ tài khoản").fill("Nguyễn Văn Hùng");
    await hung.page.getByLabel("Tên chủ tài khoản").blur();
    await expect(hung.page.getByLabel("Tên chủ tài khoản")).toHaveValue("NGUYEN VAN HUNG");
    await expect(hung.page.getByRole("img", { name: "Mã QR xem trước" })).toBeVisible();
    await expect(
      hung.page.getByText(
        "Chỉ người trong nhóm đã chọn tên mới thấy số tài khoản này. Bạn xóa được bất cứ lúc nào.",
      ),
    ).toBeVisible();
    await expectNoSeriousA11y(hung.page, hung.page.getByRole("button", { name: "Lưu tài khoản" }));
    await hung.page.getByRole("button", { name: "Lưu tài khoản" }).click();
    await hung.page.waitForURL(new RegExp(`/k/${slug}/tra-tien$`));
    await expect(hung.page.getByText(/Nhận tiền vào: MB Bank ···2222/)).toBeVisible();

    // Thẻ xem trước công khai: kèo đang có tiền và số TK, người lạ chỉ thấy tên kèo, người rủ, trạng thái.
    const stranger = await newDevice(browser);
    const html = await (await stranger.request.get(`/k/${slug}`)).text();
    const meta = (html.match(/<meta [^>]*>/g) ?? []).filter((m) =>
      /og:|twitter:|description/.test(m),
    );
    expect(meta.join("\n")).toContain("Hùng rủ đi Vũng Tàu 2N1Đ");
    expect(meta.join("\n")).not.toMatch(/₫|870|2610|2\.610|0000 ?1111|Homestay|MB Bank|nợ/);
    const ogUrl = new URL(/property="og:image" content="([^"]+)"/.exec(meta.join("\n"))![1]);
    const og = await stranger.request.get(ogUrl.pathname + ogUrl.search.replaceAll("&amp;", "&"));
    expect(og.headers()["content-type"]).toBe("image/png");
    expect(og.headers()["cache-control"]).not.toContain("immutable");
    const png = await og.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    const missing = await stranger.request.get(ogUrl.pathname.replace(slug, "A".repeat(16)));
    expect(missing.status()).toBe(404);
    await stranger.close();

    // AC-13.7: máy mới của Khoa → tab Kèo "Xem mình cần trả bao nhiêu" → chạm tên → S10.
    const khoa = await device(browser);
    await khoa.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await fakeShareSheet(khoa.page, "AbortError");
    await khoa.page.goto(`/k/${slug}`);
    await expect(khoa.page.getByText("Bạn là ai trong nhóm?")).toBeVisible();
    await khoa.page.getByRole("button", { name: "Xem mình cần trả bao nhiêu" }).click();
    await khoa.page.getByRole("button", { name: /^Khoa/ }).click();
    await khoa.page.waitForURL(new RegExp(`/k/${slug}/tra-tien$`));

    // AC-13.1
    const card = debtCard(khoa.page);
    await expect(card.getByText("Vũng Tàu 2N1Đ · lần 1/1")).toBeVisible();
    await expect(card.getByText("870.000 ₫", { exact: true }).first()).toBeVisible();
    await expect(card.getByText("Chưa chuyển")).toBeVisible();
    await expect(card.getByRole("img", { name: /Mã QR chuyển/ })).toBeVisible();
    await expect(card.getByText("Có máy thứ hai thì quét thẳng mã này.")).toBeVisible();
    await expect(card.getByText("MB Bank")).toBeVisible();
    await expect(card.getByText("NGUYEN VAN HUNG")).toBeVisible();
    await expect(card.getByText("0000 1111 2222")).toBeVisible();
    await expect(card.getByText("GOPKEO VT2 KHOA")).toBeVisible();
    await expectNoSeriousA11y(khoa.page, card.getByRole("button", { name: "Lưu ảnh QR" }));

    // AC-13.2: copy số trơn.
    const clipboard = () => khoa.page.evaluate(() => navigator.clipboard.readText());
    await card.getByRole("button", { name: "Copy số tiền" }).click();
    await expect.poll(clipboard).toBe("870000");
    await card.getByRole("button", { name: "Copy số tk" }).click();
    await expect.poll(clipboard).toBe("000011112222");
    await card.getByRole("button", { name: "Copy nội dung" }).click();
    await expect.poll(clipboard).toBe("GOPKEO VT2 KHOA");

    // AC-13.3: "Lưu ảnh QR" tải về PNG.
    const download = khoa.page.waitForEvent("download");
    await card.getByRole("button", { name: "Lưu ảnh QR" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.png$/);

    // Hai nút ảnh cùng một hàng, chữ không xuống dòng ở 360px.
    const [save, send] = await Promise.all(
      ["Lưu ảnh QR", "Gửi ảnh"].map((name) => card.getByRole("button", { name }).boundingBox()),
    );
    expect(Math.abs(save!.y - send!.y)).toBeLessThan(1);
    expect(save!.height).toBe(48);

    // "Gửi ảnh": đóng bảng chia sẻ thì không báo lỗi, không tự tải ảnh.
    let extraDownload = false;
    khoa.page.on("download", () => (extraDownload = true));
    await card.getByRole("button", { name: "Gửi ảnh" }).click();
    await expect
      .poll(() => sharedFiles(khoa.page))
      .toEqual([expect.stringMatching(/^gopkeo-qr-.*\.png\|image\/png\|true$/)]);
    await expect(card.getByRole("alert")).toHaveCount(0);

    // E2E 8 (AC-22.1, AC-22.2): gộp nợ.
    await khoa.page.getByRole("button", { name: "Xem chi tiết" }).click();
    const sheet = khoa.page.getByRole("dialog", { name: "Vì sao bạn chuyển số này?" });
    await expect(
      sheet.getByText("Homestay 2.610.000 ₫ · Hùng trả · phần bạn 870.000 ₫"),
    ).toBeVisible();
    await expect(
      sheet.getByText("Tổng phần của bạn 870.000 ₫ − bạn đã trả 0 ₫ = bạn cần chuyển 870.000 ₫"),
    ).toBeVisible();
    await expect(sheet.getByText("Chuyển cho Hùng 870.000 ₫")).toBeVisible();
    await sheet.getByRole("button", { name: "Đóng" }).click();

    expect(extraDownload).toBe(false); // đã qua vài bước, tải muộn cũng bị bắt

    // AC-14.1: đánh dấu đã chuyển → P14.
    await card.getByRole("button", { name: "Mình đã chuyển 870.000 ₫ cho Hùng" }).click();
    await expect(khoa.page.getByText(/Đã ghi nhận bạn chuyển cho\s*Hùng/)).toBeVisible();
    await expect(khoa.page.getByText(/Bạn không cần chuyển cho ai nữa\./)).toBeVisible();
    await expect(khoa.page.getByText(/✓ Đã chuyển · \d{2}:\d{2}/)).toBeVisible();
    await expectNoSeriousA11y(khoa.page, khoa.page.getByRole("button", { name: "Hoàn tác" }));

    // Tiến độ cả nhóm ở tab Kèo của Hùng: 1/2 lần chuyển (AC-17.1).
    await hung.page.goto(`/k/${slug}`);
    await expect(hung.page.getByText("Xong 1/2 lần chuyển")).toBeVisible();

    // AC-14.2: hoàn tác → quay lại "Chưa chuyển".
    await khoa.page.getByRole("button", { name: "Hoàn tác" }).click();
    await expect(debtCard(khoa.page).getByText("Chưa chuyển")).toBeVisible();
  });

  test("E2E 9: máy mới chọn tên Hùng phải đợi 24 giờ; Hùng đổi số TK → Khoa thấy cảnh báo", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const hung = await createTripAsHung(browser);
    const { slug } = hung;
    const khoa = await joinAs(browser, slug, "Khoa");
    await closeAndAddHomestay(hung, slug);
    await saveAccount(hung.page, slug, "000011112222");

    // AC-23.1: máy B chọn tên Hùng (xác nhận máy mới) → S9 báo chờ 24 giờ, không lưu được.
    const other = await device(browser);
    await other.page.goto(`/k/${slug}/tra-tien/tai-khoan`);
    await other.page.getByRole("button", { name: /^Hùng/ }).click();
    await other.page.getByRole("button", { name: "Đúng, mình là Hùng" }).click();
    await expect(
      other.page.getByText(
        /^Máy mới cần đợi 24 giờ mới được đổi tài khoản nhận tiền\. Bạn dùng máy cũ, hoặc quay lại sau \d{2}:\d{2} \d{1,2}\/\d{1,2}\.$/,
      ),
    ).toBeVisible();
    await expect(other.page.getByRole("button", { name: "Lưu tài khoản" })).toBeDisabled();
    await expect(other.page.getByRole("button", { name: "Xóa tài khoản" })).toBeDisabled();

    // Lần nhập đầu không cảnh báo (AC-23.4).
    await khoa.page.goto(`/k/${slug}/tra-tien`);
    await expect(debtCard(khoa.page).getByText("0000 1111 2222")).toBeVisible();
    await expect(debtCard(khoa.page).getByText(/vừa đổi tài khoản/)).toHaveCount(0);

    // Hùng (máy tạo kèo) đổi số TK → Khoa thấy cảnh báo trên thẻ.
    await saveAccount(hung.page, slug, "999988887777");
    await khoa.page.reload();
    await expect(
      debtCard(khoa.page).getByText(
        /^Hùng vừa đổi tài khoản nhận tiền lúc \d{2}:\d{2} \d{1,2}\/\d{1,2}, hãy hỏi lại Hùng trong Zalo trước khi chuyển\.$/,
      ),
    ).toBeVisible();
    await expect(debtCard(khoa.page).getByText("9999 8888 7777")).toBeVisible();
  });

  test("AC-12.10: chung máy, đổi sang tên khác rồi bấm Back về S9: không giữ tài khoản của người trước", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const { page, slug } = await createTripAsHung(browser);
    const main = page.locator("main:visible");
    await closeTrip(page, slug);
    await saveAccount(page, slug, "000011112222");
    await page.goto(`/k/${slug}/tra-tien/tai-khoan`);
    await expect(main.getByLabel("Số tài khoản")).toHaveValue("000011112222");
    await main.getByRole("link", { name: "Quay lại Trả tiền" }).click();
    await page.getByRole("link", { name: "Kèo", exact: true }).click();
    await main.getByRole("button", { name: "Không phải bạn?" }).click();
    await main.getByRole("button", { name: "Chọn tên của bạn" }).click();
    await main.getByRole("dialog").getByLabel("Tên của bạn").fill("Mai");
    await main.getByRole("dialog").getByRole("button", { name: "Vào kèo" }).click();
    await expect(main.getByText(/Bạn là\s*Mai/)).toBeVisible();
    await page.goBack();
    await page.goBack();
    await page.waitForURL(/\/tai-khoan$/);
    // Số nhớ trên máy vẫn điền sẵn, nhưng phải có dòng báo để Mai không lưu nhầm tài khoản của Hùng.
    await expect(main.getByText(/^Đang điền sẵn tài khoản đã lưu trên máy này/)).toBeVisible();
    await main.getByRole("button", { name: "Xóa trắng" }).click();
    await expect(main.getByLabel("Số tài khoản")).toHaveValue("");
    await expect(main.getByLabel("Số tài khoản")).toBeFocused();
  });
});
