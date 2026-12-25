import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { closeTrip, expectNoSeriousA11y, fakeShareSheet, newDevice, sharedFiles } from "./helpers";

// Slice 04 — chi tiêu (05-test-plan §4 mục 2 và phần chi tiêu của mục 5; 06-acceptance AC-09..AC-11).
// Mỗi máy là một browser context với IP riêng (newDevice). Dữ liệu dựng qua giao diện như người dùng thật:
// Hùng tạo kèo, từng người mở link → chạm vote → gõ tên; mỗi khoản chi do chính người trả ghi ở S7.
// Playwright chuẩn hóa khoảng trắng khi so chữ, nên "870.000 ₫" khớp cả khi app dùng NBSP trước ₫.

// Mỗi test mở 3–7 máy (browser context); chạy song song nhiều worker thì server ở máy trả lời chậm hơn 5 giây mặc định.
const expect = baseExpect.configure({ timeout: 15_000 });

type Device = { context: BrowserContext; page: Page };

async function createTripAsHung(browser: Browser): Promise<Device & { slug: string }> {
  const context = await newDevice(browser);
  const page = await context.newPage();
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: /^Ngày 15\// }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/k\/[A-Za-z0-9]{16}\/chia-se$/);
  const slug = page.url().split("/k/")[1].split("/")[0];
  return { context, page, slug };
}

// Người mới mở link, chạm vote, gõ tên → đã là thành viên trên máy này.
async function joinAs(browser: Browser, slug: string, name: string): Promise<Device> {
  const context = await newDevice(browser);
  const page = await context.newPage();
  await page.goto(`/k/${slug}`);
  await page.getByRole("checkbox").first().click();
  await page.getByLabel("Tên của bạn").fill(name);
  await page.getByRole("button", { name: "Vào kèo" }).click();
  // Chờ dòng "Bạn là …" (không tự ẩn) thay vì toast 2,5 giây: máy chậm có thể lỡ toast.
  await expect(page.getByText(new RegExp(`Bạn là\\s*${name}`))).toBeVisible();
  return { context, page };
}

// Ô "Chia cho ai?" (P09): mỗi người là một chip bật/tắt (checkbox) trong nhóm có tên "Chia cho ai?".
const splitGroup = (page: Page) => page.getByRole("group", { name: "Chia cho ai?" });
const chip = (page: Page, name: string) =>
  splitGroup(page).getByRole("checkbox", { name, exact: true });

async function openAddExpense(page: Page, slug: string) {
  await page.goto(`/k/${slug}/chi-tieu/them`);
  await expect(page.getByRole("heading", { name: "Thêm khoản chi" })).toBeVisible();
}

// Ghi khoản chi trên máy người trả (Ai đã trả mặc định = tôi, Chia cho ai mặc định = cả nhóm — AC-09.5).
async function addExpense(
  page: Page,
  slug: string,
  spec: { amount: string; title: string; exclude?: string[] },
) {
  await openAddExpense(page, slug);
  await page.getByLabel("Số tiền").fill(spec.amount);
  await page.getByLabel("Cho việc gì").fill(spec.title);
  for (const name of spec.exclude ?? []) await chip(page, name).click();
  await page.getByRole("button", { name: "Lưu khoản chi" }).click();
  await page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
  await expect(
    page.getByText(`Đã lưu khoản ${spec.title}. App đã tính lại phần mỗi người.`),
  ).toBeVisible();
}

const balanceRow = (page: Page, name: RegExp) =>
  page
    .getByRole("region", { name: "Ai trả thêm, ai nhận lại" })
    .getByRole("listitem")
    .filter({ hasText: name });

const chiTieuDot = (page: Page) =>
  page
    .getByRole("navigation", { name: "Trang kèo" })
    .getByRole("link", { name: /Chi tiêu/ })
    .getByLabel("có việc cần làm");

test.describe("@slice04 chi tiêu", () => {
  test("E2E 2: bảng chi tiêu trống → ghi 3 khoản mẫu → S8 số dư khớp U-B1; S7 câu chia đều và làm tròn", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const hung = await createTripAsHung(browser);
    const { slug } = hung;

    // R2: chưa chốt thì không có thanh tab, mở thẳng link Chi tiêu chỉ thấy lời nhắc chốt.
    for (const path of ["chi-tieu", "chi-tieu/them", "tra-tien", "lich-trinh"]) {
      await hung.page.goto(`/k/${slug}/${path}`);
      await expect(hung.page.getByRole("heading", { name: "Kèo chưa chốt" })).toBeVisible();
      await expect(hung.page.getByRole("navigation", { name: "Trang kèo" })).toHaveCount(0);
    }
    await expectNoSeriousA11y(
      hung.page,
      hung.page.getByRole("link", { name: "Về trang chọn ngày" }),
    );

    const linh = await joinAs(browser, slug, "Linh");
    const tuan = await joinAs(browser, slug, "Tuấn");
    const others: Device[] = [];
    for (const name of ["Mai", "Thảo", "Nam", "Khoa"])
      others.push(await joinAs(browser, slug, name));
    const mai = others[0];

    await closeTrip(hung.page, slug);
    // AC-10.3: chưa có khoản nào.
    await hung.page.goto(`/k/${slug}/chi-tieu`);
    await expect(hung.page.getByText("Chưa có khoản chi nào")).toBeVisible();
    const addButton = hung.page
      .getByRole("link", { name: "Thêm khoản chi" })
      .or(hung.page.getByRole("button", { name: "Thêm khoản chi" }));
    await expect(addButton).toBeVisible();
    await expectNoSeriousA11y(hung.page, hung.page.getByText("Chưa có khoản chi nào"));

    // AC-09.5: mặc định Ai đã trả = tôi, Chia cho ai = cả nhóm (7 người).
    await openAddExpense(hung.page, slug);
    const payer = hung.page.getByRole("radiogroup", { name: "Ai đã trả?" });
    await expect(payer.getByRole("radio", { checked: true })).toHaveAccessibleName("Hùng");
    await payer.getByRole("radio", { name: "Mai" }).click();
    await expect(payer.getByRole("radio", { checked: true })).toHaveAccessibleName("Mai"); // chỉ chọn được một người
    await expect(splitGroup(hung.page).getByRole("checkbox", { checked: true })).toHaveCount(7);
    await expectNoSeriousA11y(hung.page, hung.page.getByRole("button", { name: "Lưu khoản chi" }));
    await expect(hung.page.getByRole("navigation", { name: "Trang kèo" })).toHaveCount(0); // S7 không có tab

    await addExpense(hung.page, slug, { amount: "2800000", title: "Homestay" });
    await addExpense(linh.page, slug, { amount: "2450000", title: "Hải sản tối" });

    // Tuấn ở S7: 600.000 chia 7 → câu làm tròn (AC-09.2, U-S3); bỏ Mai, Thảo → chia đều 5 người (AC-09.1).
    await openAddExpense(tuan.page, slug);
    await tuan.page.getByLabel("Số tiền").fill("600000");
    await tuan.page.getByLabel("Cho việc gì").fill("Bia");
    await expect(
      tuan.page.getByText(
        "Chia lẻ nên làm tròn đến 1.000 ₫: 86.000 ₫ mỗi người, riêng Tuấn (người trả) 84.000 ₫.",
      ),
    ).toBeVisible();
    await chip(tuan.page, "Mai").click();
    await chip(tuan.page, "Thảo").click();
    await expect(chip(tuan.page, "Mai")).not.toBeChecked();
    await expect(tuan.page.getByText("Chia đều 5 người, mỗi người 120.000 ₫")).toBeVisible();
    await expect(tuan.page.getByText("Mai và Thảo không bị tính khoản này.")).toBeVisible();
    await expect(tuan.page.getByText(/Chia lẻ nên làm tròn/)).toHaveCount(0);
    await tuan.page.getByRole("button", { name: "Lưu khoản chi" }).click();
    // AC-09.3: về S8 và toast.
    await tuan.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
    await expect(
      tuan.page.getByText("Đã lưu khoản Bia. App đã tính lại phần mỗi người."),
    ).toBeVisible();

    // AC-10.1: S8 của Hùng.
    await hung.page.goto(`/k/${slug}/chi-tieu`);
    await expect(hung.page.getByText("Chi tiêu · 3 khoản · 5.850.000 ₫")).toBeVisible();
    await expect(
      hung.page.getByText("Tuấn trả · chia 5, trừ Mai và Thảo · 120.000 ₫/người"),
    ).toBeVisible();
    await expect(hung.page.getByText("Hùng trả · chia 7 · 400.000 ₫/người")).toBeVisible();
    await expect(hung.page.getByText("Linh trả · chia 7 · 350.000 ₫/người")).toBeVisible();
    const expected: [RegExp, string][] = [
      [/^\s*Hùng/, "được nhận lại 1.930.000 ₫"],
      [/^\s*Linh/, "được nhận lại 1.580.000 ₫"],
      [/^\s*Tuấn/, "cần trả 270.000 ₫"],
      [/^\s*Mai/, "cần trả 750.000 ₫"],
      [/^\s*Thảo/, "cần trả 750.000 ₫"],
      [/^\s*Nam/, "cần trả 870.000 ₫"],
      [/^\s*Khoa/, "cần trả 870.000 ₫"],
    ];
    for (const [name, text] of expected) {
      await expect(balanceRow(hung.page, name)).toContainText(text);
    }
    await expectNoSeriousA11y(hung.page, hung.page.getByText("Chi tiêu · 3 khoản · 5.850.000 ₫"));

    // AC-11.1: Bia do Tuấn ghi và trả → Tuấn và Hùng (người tạo) thấy nút sửa; Mai không thấy.
    await expect(hung.page.getByRole("link", { name: "Sửa khoản Bia" })).toBeVisible();
    await tuan.page.goto(`/k/${slug}/chi-tieu`);
    await expect(tuan.page.getByRole("link", { name: "Sửa khoản Bia" })).toBeVisible();
    await mai.page.goto(`/k/${slug}/chi-tieu`);
    await expect(
      mai.page.getByText("Tuấn trả · chia 5, trừ Mai và Thảo · 120.000 ₫/người"),
    ).toBeVisible();
    await expect(mai.page.getByRole("link", { name: "Sửa khoản Bia" })).toHaveCount(0);

    for (const d of [hung, linh, tuan, ...others]) await d.context.close();
  });

  test("E2E 5 (phần chi tiêu): người khác thêm/sửa khoản → chấm đỏ tab Chi tiêu, banner; Đã hiểu → mất", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const hung = await createTripAsHung(browser);
    const { slug } = hung;
    const tuan = await joinAs(browser, slug, "Tuấn");
    const mai = await joinAs(browser, slug, "Mai");
    await closeTrip(hung.page, slug);

    // Tuấn thêm Bia 600.000 chia cả nhóm (3 người) → Mai bị tính 200.000 ₫ (AC-11.7).
    await addExpense(tuan.page, slug, { amount: "600000", title: "Bia" });

    // Mai đang ở tab Kèo → chấm đỏ trên tab Chi tiêu.
    await mai.page.goto(`/k/${slug}`);
    await expect(chiTieuDot(mai.page)).toHaveCount(1);
    await mai.page
      .getByRole("navigation", { name: "Trang kèo" })
      .getByRole("link", { name: /Chi tiêu/ })
      .click();
    await mai.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
    await expect(
      mai.page.getByText(
        /Tuấn vừa thêm khoản Bia 600\.000\s₫ \(\d{2}:\d{2}\): phần của bạn 200\.000\s₫\./,
      ),
    ).toBeVisible();
    await expect(chiTieuDot(mai.page)).toHaveCount(0); // không có chấm trên tab đang mở (E3)
    await expectNoSeriousA11y(mai.page, mai.page.getByRole("button", { name: "Đã hiểu" }));
    await mai.page.getByRole("button", { name: "Đã hiểu" }).click();
    await expect(mai.page.getByRole("button", { name: "Đã hiểu" })).toHaveCount(0);
    await expect(mai.page.getByText(/Tuấn vừa thêm khoản Bia/)).toHaveCount(0);
    await mai.page.reload();
    await expect(mai.page.getByText(/Tuấn vừa thêm khoản Bia/)).toHaveCount(0);

    // Tuấn sửa Bia: bỏ Mai → chia 2 người.
    await tuan.page.goto(`/k/${slug}/chi-tieu`);
    await tuan.page.getByRole("link", { name: "Sửa khoản Bia" }).click();
    await tuan.page.waitForURL(/\/chi-tieu\/[0-9a-f-]{36}$/);
    await chip(tuan.page, "Mai").click();
    await tuan.page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await tuan.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));

    // Mai ở tab Kèo thấy chấm đỏ Chi tiêu; mở Chi tiêu thấy banner P11.
    await mai.page.goto(`/k/${slug}`);
    await expect(chiTieuDot(mai.page)).toHaveCount(1);
    await mai.page.goto(`/k/${slug}/chi-tieu`);
    await expect(
      mai.page.getByText(/Tuấn vừa sửa khoản Bia \(\d{2}:\d{2}\): chia 3 người → chia 2 người\./),
    ).toBeVisible();
    await expect(mai.page.getByText("Trước thay đổi này")).toBeVisible();
    await expect(mai.page.getByText("Bây giờ bạn trả")).toBeVisible();
    await expect(mai.page.getByText("Hùng, Tuấn: mỗi người trả thêm 100.000 ₫.")).toBeVisible();
    // Chưa có thanh toán → không có phần "được hoàn lại" (slice 05).
    await expect(mai.page.getByText("Bạn được hoàn lại")).toHaveCount(0);
    // AC-11.4: nhãn "Đã sửa".
    await expect(mai.page.getByText("Đã sửa", { exact: true })).toBeVisible();

    await mai.page.getByRole("button", { name: "Đã hiểu" }).click();
    await expect(mai.page.getByText(/Tuấn vừa sửa khoản Bia/)).toHaveCount(0);
    await mai.page.goto(`/k/${slug}`);
    await expect(chiTieuDot(mai.page)).toHaveCount(0);

    // Mở lại để chọn ngày rồi xóa khoản cuối (R2): người xóa thấy đã xóa, Hùng vẫn đọc và tắt được banner.
    await hung.page.goto(`/k/${slug}/chi-tieu`);
    await hung.page.getByRole("button", { name: "Đã hiểu" }).click();
    await expect(hung.page.getByRole("button", { name: "Đã hiểu" })).toHaveCount(0);
    await hung.page.goto(`/k/${slug}`);
    await hung.page.getByRole("button", { name: "Chọn lại ngày đi" }).click();
    await hung.page.getByRole("button", { name: "Mở lại" }).click();
    await expect(hung.page.getByRole("checkbox").first()).toBeVisible();
    await tuan.page.goto(`/k/${slug}/chi-tieu`);
    await tuan.page.getByRole("link", { name: "Sửa khoản Bia" }).click();
    await tuan.page.getByRole("button", { name: "Xóa khoản chi" }).click();
    await tuan.page.getByRole("button", { name: "Xóa khoản này" }).click();
    await expect(tuan.page.getByRole("heading", { name: "Kèo chưa chốt" })).toBeVisible();
    await expect(tuan.page.getByText(/^Đã xóa khoản Bia/)).toBeVisible();
    await hung.page.goto(`/k/${slug}/chi-tieu`);
    await expect(hung.page.getByRole("heading", { name: "Kèo chưa chốt" })).toBeVisible();
    await expect(hung.page.getByText(/Tuấn vừa xóa khoản Bia/)).toBeVisible();
    await hung.page.getByRole("button", { name: "Đã hiểu" }).click();
    await expect(hung.page.getByText(/Tuấn vừa xóa khoản Bia/)).toHaveCount(0);

    for (const d of [hung, tuan, mai]) await d.context.close();
  });

  test("AC-11.5 hai máy cùng sửa Bia: máy lưu sau thấy 'Số liệu vừa thay đổi. Mình đã tải số mới.' và số của máy trước", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const hung = await createTripAsHung(browser);
    const { slug } = hung;
    const tuan = await joinAs(browser, slug, "Tuấn");
    await closeTrip(hung.page, slug);
    await addExpense(tuan.page, slug, { amount: "600000", title: "Bia" });

    // Cả hai mở form sửa Bia (Hùng là người tạo kèo, Tuấn là người ghi + trả).
    await tuan.page.getByRole("link", { name: "Sửa khoản Bia" }).click();
    await tuan.page.waitForURL(/\/chi-tieu\/[0-9a-f-]{36}$/);
    const editUrl = new URL(tuan.page.url()).pathname;
    await hung.page.goto(editUrl);
    await expect(hung.page.getByLabel("Số tiền")).toHaveValue(/600[.]?000/);

    // Máy A (Tuấn) lưu trước: 900.000.
    // Next giữ trang "Thêm khoản chi" vừa dùng (ẩn) trong DOM: chỉ tìm ô trong trang đang hiện.
    await tuan.page.locator("main:visible").getByLabel("Số tiền").fill("900000");
    await tuan.page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await tuan.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));

    // Máy B (Hùng) đang gõ dở thì trang tự tải lại (quay lại tab): lịch sử có lần sửa của A, chữ đang gõ còn nguyên.
    const edited = hung.page.getByText(/600\.000\s₫ → 900\.000\s₫/);
    const fixed = hung.page.getByLabel("Phần của Tuấn");
    await hung.page.getByRole("radio", { name: "Chia không đều" }).check();
    await fixed.fill("200000");
    await hung.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(edited).toBeVisible();
    await expect(fixed).toHaveValue("200.000");
    await expect(hung.page.getByLabel("Số tiền")).toHaveValue("600.000");

    // B lưu với bản cũ → báo STALE và form hiện số của A.
    await hung.page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await expect(hung.page.getByText("Số liệu vừa thay đổi. Mình đã tải số mới.")).toBeVisible();
    await expect(hung.page).toHaveURL(new RegExp(`${editUrl}$`));
    await expect(hung.page.getByLabel("Số tiền")).toHaveValue(/900[.]?000/);
    // B sửa tiếp trên số mới và lưu được.
    await hung.page.getByLabel("Số tiền").fill("950000");
    await hung.page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await hung.page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
    await expect(hung.page.getByText(/950\.000\s₫/).first()).toBeVisible();

    for (const d of [hung, tuan]) await d.context.close();
  });

  test("lưu xong mở lại 'Thêm khoản chi' bằng nút thì form trống, không giữ số vừa nhập", async ({
    browser,
  }) => {
    const hung = await createTripAsHung(browser);
    await closeTrip(hung.page, hung.slug);
    await addExpense(hung.page, hung.slug, { amount: "600000", title: "Bia" });
    await hung.page.getByRole("link", { name: "Thêm khoản chi" }).click();
    const form = hung.page.locator("main:visible");
    await expect(form.getByRole("heading", { name: "Thêm khoản chi" })).toBeVisible();
    await expect(form.getByLabel("Số tiền")).toHaveValue("");
    await expect(form.getByLabel("Cho việc gì")).toHaveValue("");
    await hung.context.close();
  });
});

test.describe("@slice07 nhập số riêng", () => {
  test("AC-09.6 Tuấn 2 suất bia: nhập số riêng, xem trước đúng, lưu, sửa lại thấy số riêng, lịch sử có dòng số riêng", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const hung = await createTripAsHung(browser);
    const { slug, page } = hung;
    const tuan = await joinAs(browser, slug, "Tuấn");
    const mai = await joinAs(browser, slug, "Mai");
    await closeTrip(hung.page, slug);

    await openAddExpense(page, slug);
    // Màn mặc định không có ô số riêng (một chạm vẫn là chia đều).
    await expect(page.getByLabel("Phần của Tuấn")).toHaveCount(0);
    // Đọc giọng nói / dán chữ đầy đủ (AC-09.11).
    await page.getByLabel("Số tiền").fill("400 nghìn");
    await page.getByLabel("Cho việc gì").fill("Bia");
    await expect(page.getByLabel("Số tiền")).toHaveValue("400.000");
    // AC-09.13: nút đảo chiều.
    await page.getByRole("button", { name: "Bỏ chọn hết" }).click();
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Chọn cả nhóm" }).click();
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(3);
    await expect(page.getByRole("button", { name: "Bỏ chọn hết" })).toBeVisible();
    await page.getByRole("radio", { name: "Chia không đều" }).check();
    await page.getByLabel("Phần của Tuấn").fill("200000");
    await expect(page.getByText("Tuấn trả 200.000 ₫.")).toBeVisible();
    await expect(page.getByText("2 người còn lại, mỗi người 100.000 ₫")).toBeVisible();
    await expectNoSeriousA11y(page, page.getByLabel("Phần của Tuấn"));

    // Số riêng vượt tổng → báo lỗi, không lưu.
    await page.getByLabel("Phần của Tuấn").fill("500000");
    await page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await expect(
      page.getByText(/^Các phần đã nhập cộng lại 500\.000\s₫, nhiều hơn số tiền 400\.000\s₫\.$/),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/chi-tieu/them$`));
    // Gõ 0 = không tính người này: chỉ luôn cách làm đúng.
    await page.getByLabel("Phần của Tuấn").fill("0");
    await page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await expect(
      page.getByText(
        "Phần của Tuấn: phải lớn hơn 0 (không tính người này thì chạm bỏ tên ở mục Chia cho ai?)",
      ),
    ).toBeVisible();

    await page.getByLabel("Phần của Tuấn").fill("200000");
    await page.getByRole("button", { name: "Lưu khoản chi" }).click();
    await page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
    await expect(balanceRow(page, /Tuấn/)).toContainText(/200\.000\s₫/);

    // AC-10.6: Mai không sửa được nhưng xem được phần của từng người.
    await mai.page.goto(`/k/${slug}/chi-tieu`);
    await expect(mai.page.getByRole("link", { name: "Sửa khoản Bia" })).toHaveCount(0);
    await mai.page.getByRole("link", { name: "Xem chi tiết khoản Bia" }).click();
    const parts = mai.page.getByRole("list", { name: "Phần của từng người" });
    await expect(parts.getByRole("listitem")).toHaveText([
      /Hùng\s*100\.000\s₫/,
      /Tuấn\s*200\.000\s₫/,
      /Mai\s*100\.000\s₫/,
    ]);
    await expectNoSeriousA11y(mai.page, parts);

    // Mở sửa: ô số riêng hiện sẵn; bỏ số riêng → lịch sử có dòng "Số riêng của Tuấn".
    await page.getByRole("link", { name: "Sửa khoản Bia" }).click();
    const form = page.locator("main:visible");
    await expect(form.getByLabel("Phần của Tuấn")).toHaveValue("200.000");
    await form.getByLabel("Phần của Tuấn").fill("");
    await expect(form.getByText(/Chia lẻ nên làm tròn/)).toBeVisible();
    await form.getByRole("button", { name: "Lưu khoản chi" }).click();
    await page.waitForURL(new RegExp(`/k/${slug}/chi-tieu$`));
    await page.getByRole("link", { name: "Sửa khoản Bia" }).click();
    await expect(
      page.locator("main:visible").getByText(/Phần riêng của Tuấn: 200\.000\s₫ → không có/),
    ).toBeVisible();

    for (const d of [hung, tuan, mai]) await d.context.close();
  });
});

// Slice 09 — "Ảnh tổng kết" (PRD R14, AC-27.1..27.4): PNG dọc hợp lệ, không tràn ngang, axe.
test.describe("@slice09 ảnh tổng kết", () => {
  test("S8 → Ảnh tổng kết: ảnh PNG dọc, có nút Lưu ảnh, không tràn ngang, axe sạch", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const hung = await createTripAsHung(browser);
    const tuan = await joinAs(browser, hung.slug, "Tuấn");
    await closeTrip(hung.page, hung.slug);
    await addExpense(hung.page, hung.slug, { amount: "600000", title: "Tiền phòng" });

    const page = hung.page;
    await fakeShareSheet(page, "NotAllowedError");
    await page.reload();
    await page.getByRole("button", { name: "Ảnh tổng kết" }).click();
    const img = page.getByRole("img", { name: "Ảnh tổng kết kèo Vũng Tàu 2N1Đ" });
    await expect(img).toBeVisible();
    const info = await img.evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      const bytes = atob(el.src.split(",")[1]).slice(0, 8);
      return {
        src: el.src.slice(0, 22),
        sig: [...bytes].map((c) => c.charCodeAt(0)),
        w: el.naturalWidth,
        h: el.naturalHeight,
      };
    });
    expect(info.src).toBe("data:image/png;base64,");
    expect(info.sig).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(info.w).toBe(1440);
    expect(info.h).toBeGreaterThan(info.w); // ảnh dọc
    const save = page.getByRole("link", { name: "Lưu ảnh" });
    await expect(save).toHaveAttribute("download", "gopkeo-tong-ket.png");
    // Chia sẻ lỗi (không phải người dùng đóng bảng): tự lưu ảnh như cũ.
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "Gửi ảnh" }).click();
    expect((await saved).suggestedFilename()).toBe("gopkeo-tong-ket.png");
    await expect.poll(() => sharedFiles(page)).toEqual(["gopkeo-tong-ket.png|image/png|true"]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await expectNoSeriousA11y(page, img);
    for (const d of [hung, tuan]) await d.context.close();
  });
});
