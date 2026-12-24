import { expect as baseExpect, test, type Page } from "@playwright/test";
import {
  expectNoSeriousA11y,
  expectOneLine,
  fakeShareSheet,
  newDevice,
  sharedFiles,
} from "./helpers";

// v1.2 PR 2 — hai kiểu ảnh tổng kết (AC-27.5..27.8). Đọc đúng chữ được vẽ bằng cách ghi lại fillText của canvas.
const expect = baseExpect.configure({ timeout: 15_000 });

// Nhóm 11 người, có tên dài, emoji và chuỗi không dấu cách.
const OTHERS = [
  "Nguyễn Hoàng Phương Thảo Vy",
  "Tuấn 🍺🍺",
  "M".repeat(30),
  "Mai",
  "Nam",
  "Khoa",
  "Linh",
  "Vy",
  "Bình",
  "Dũng",
];
const TITLE = "Vũng Tàu 2N1Đ 🏖️ hội bạn thân mười năm đi biển cùng nhau";

async function spyCanvas(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { drawnText: string[] };
    w.drawnText = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      w.drawnText.push(args[0]);
      return original.apply(this, args);
    };
  });
}
const drawnText = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { drawnText: string[] };
    return w.drawnText
      .splice(0)
      .join("\n")
      .replace(/\u00a0/g, " ");
  });

test.describe("@recap ảnh tổng kết hai kiểu", () => {
  test("AC-27.5..27.8: Chốt sổ có trung bình và tỷ lệ; Kỷ niệm không lộ tên, nợ, link; đổi kiểu, lưu, gửi", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const page = await (await newDevice(browser)).newPage();
    const main = page.locator("main:visible");
    await spyCanvas(page);
    await fakeShareSheet(page, "AbortError");
    await page.goto("/tao");
    await page.getByLabel("Tên chuyến đi").fill(TITLE);
    await page.getByLabel("Tên của bạn").fill("Hùng");
    await page.getByRole("button", { name: "Tháng sau" }).click();
    await page.getByRole("button", { name: /^Ngày 14\// }).click();
    await page.getByRole("button", { name: "+ Thêm chỗ ở (không bắt buộc)" }).click();
    await page.getByLabel("Tên chỗ ở 1").fill("Homestay Biển Xanh");
    await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
    await page.waitForURL(/\/chia-se$/);
    const slug = page.url().split("/k/")[1].split("/")[0];
    const join = async (name: string) => {
      const device = await newDevice(browser);
      const guest = await device.newPage();
      await guest.goto(`/k/${slug}`);
      await guest.getByRole("checkbox").first().click();
      await guest.getByLabel("Tên của bạn").fill(name);
      await guest.getByRole("button", { name: "Vào kèo" }).click();
      await expect(guest.getByText(/^Bạn là (?!ai)/)).toBeVisible(); // không phải tiêu đề "Bạn là ai?"
      await device.close();
    };
    await Promise.all(OTHERS.slice(0, 5).map(join));
    await Promise.all(OTHERS.slice(5).map(join));
    // Nhóm 11 người: dãy avatar xuống hàng chứ không ép chữ bên cạnh (S2, S6).
    await page.goto(`/k/${slug}/chia-se`);
    await expectOneLine(main.getByText("Trong kèo đã có thêm 10 người"));
    await page.goto(`/k/${slug}/chot`);
    await page.getByRole("button", { name: "Chốt kèo" }).click();
    await page.waitForURL(new RegExp(`/k/${slug}(?:[?].*)?$`));

    await expectOneLine(main.getByText("11 người đi"));

    // So với 360/390 thật: trang bị đẩy rộng thì innerWidth cũng to theo nên không dùng để so được.
    const width = page.viewportSize()!.width;
    const noOverflow = () => page.evaluate((w) => document.documentElement.scrollWidth <= w, width);
    const add = async (amount: string, title: string, category?: string) => {
      await page.goto(`/k/${slug}/chi-tieu/them`);
      await expect(main.getByRole("textbox", { name: "Số tiền" })).toBeVisible();
      expect(await noOverflow()).toBe(true); // tên 30 chữ liền không đẩy rộng trang
      await main.getByRole("textbox", { name: "Số tiền" }).fill(amount);
      await main.getByLabel("Cho việc gì").fill(title);
      if (category) await main.getByRole("checkbox", { name: category, exact: true }).click();
      await main.getByRole("button", { name: "Lưu khoản chi" }).click();
      await page.waitForURL(/\/chi-tieu$/);
    };
    const sheet = main.getByRole("dialog", { name: "Ảnh tổng kết" });
    const openSheet = async () => {
      await page.goto(`/k/${slug}/chi-tieu`);
      await main.getByRole("button", { name: "Ảnh tổng kết" }).click();
      expect(await noOverflow()).toBe(true);
    };
    const summaryImg = sheet.getByRole("img", { name: `Ảnh tổng kết kèo ${TITLE}` });
    const memoryImg = sheet.getByRole("img", { name: `Ảnh kỷ niệm kèo ${TITLE}` });
    const memoryChip = sheet.getByRole("radio", { name: "Kỷ niệm" });

    // Chưa khoản nào có phân loại: không có tỷ lệ, "Kỷ niệm" ghi số khoản.
    await add("1100000", "Xăng");
    await openSheet();
    await expect(summaryImg).toBeVisible();
    expect(await drawnText(page)).not.toContain("Khác");
    await memoryChip.check({ force: true });
    await expect(memoryImg).toBeVisible();
    expect(await drawnText(page)).toContain("1 khoản chi");

    await add("2750000", "Hải sản", "Ăn uống");
    await add("1650000", "Phòng", "Chỗ ở");
    await openSheet();
    await expect(sheet.getByRole("radio", { name: "Chốt sổ" })).toBeChecked();
    await expect(summaryImg).toBeVisible();
    const summary = await drawnText(page);
    for (const s of ["Trung bình ~500.000 ₫/người", "Ăn uống 50%", "Chỗ ở 30%", "Khác 20%"])
      expect(summary).toContain(s);
    expect(summary).toContain("Hùng");
    await expectNoSeriousA11y(page, summaryImg);

    await memoryChip.check({ force: true });
    await expect(memoryImg).toBeVisible();
    const memory = await drawnText(page);
    for (const s of [
      "TỔNG KẾT CHUYẾN ĐI",
      "Homestay Biển Xanh",
      "11 người bạn",
      "5.500.000 ₫",
      "Trung bình ~500.000 ₫/người",
      "2.750.000 ₫ · 50%",
      "Lập bằng Góp Kèo",
    ])
      expect(memory).toContain(s);
    for (const name of ["Hùng", ...OTHERS]) expect(memory).not.toContain(name);
    expect(memory).not.toMatch(/Nhận|Trả|Đã chi|nợ|https?:|\/k\//i);
    expect(memory).not.toContain(slug);
    const size = await memoryImg.evaluate((el: HTMLImageElement) => [
      el.naturalWidth,
      el.naturalHeight,
    ]);
    expect(size[0]).toBe(1440);
    expect(size[1]).toBeGreaterThan(size[0]);

    const save = sheet.getByRole("link", { name: "Lưu ảnh" });
    await expect(save).toHaveAttribute("download", "gopkeo-ky-niem.png");
    const share = sheet.getByRole("button", { name: "Gửi ảnh" });
    const [a, b] = [(await save.boundingBox())!, (await share.boundingBox())!];
    expect(Math.abs(a.y - b.y)).toBeLessThan(1); // cùng một hàng
    expect(Math.abs(a.width - b.width)).toBeLessThan(4); // chênh đúng phần viền
    await share.click();
    await expect.poll(() => sharedFiles(page)).toEqual(["gopkeo-ky-niem.png|image/png|true"]);
    expect(await noOverflow()).toBe(true);
    await expectNoSeriousA11y(page, memoryImg);

    // Đổi kiểu liên tục: ảnh cuối khớp chip đang chọn.
    await sheet.getByRole("radio", { name: "Chốt sổ" }).check({ force: true });
    await memoryChip.check({ force: true });
    await sheet.getByRole("radio", { name: "Chốt sổ" }).check({ force: true });
    await expect(summaryImg).toBeVisible();
    await expect(save).toHaveAttribute("download", "gopkeo-tong-ket.png");
  });
});
