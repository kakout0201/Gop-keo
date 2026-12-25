import { expect as baseExpect, test, type Locator, type Page } from "@playwright/test";
import { clearVotes, newDevice } from "./helpers";

// Lỗi từ đợt test thật 2026-12-15 (docs/HANDOFF.md vòng #1), chạy ở cả 360px và 390px.
const expect = baseExpect.configure({ timeout: 15_000 });

async function createTrip(page: Page): Promise<string> {
  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu 2N1Đ");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Tháng sau" }).click();
  await page.getByRole("button", { name: /^Ngày 14\// }).click();
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  return page.url().split("/k/")[1].split("/")[0];
}

async function join(page: Page, slug: string, name: string) {
  await page.goto(`/k/${slug}`);
  await page.getByRole("checkbox").first().click();
  await page.getByLabel("Tên của bạn").fill(name);
  await page.getByRole("button", { name: "Vào kèo" }).click();
  await expect(page.getByText(new RegExp(`Bạn là\\s*${name}`))).toBeVisible();
}

// Cuộn vừa đủ để thấy phần tử (như trình duyệt làm khi focus), rồi kiểm mép trên, giữa, mép dưới không bị lớp khác đè.
async function expectNotCovered(target: Locator) {
  await expect(target).toBeVisible();
  const covered = await target.evaluate((el) => {
    el.scrollIntoView({ block: "nearest" });
    const r = el.getBoundingClientRect();
    return [r.top + 3, (r.top + r.bottom) / 2, r.bottom - 3]
      .map((y) => document.elementFromPoint(r.left + r.width / 2, y))
      .filter((hit) => !hit || !(el.contains(hit) || hit.contains(el)))
      .map((hit) => (hit ? `${hit.tagName} "${hit.textContent?.slice(0, 40)}"` : "ngoài màn"));
  });
  expect(covered).toEqual([]);
}

// Toast đang hiện không chồng lên nút nào trong danh sách.
async function expectToastClear(page: Page, text: string, targets: Locator[]) {
  const toast = page.getByRole("status").filter({ hasText: text });
  await expect(toast).toBeVisible();
  for (const target of targets) {
    await target.evaluate((el) => el.scrollIntoView({ block: "end" }));
    const [a, b] = [await toast.boundingBox(), await target.boundingBox()];
    expect(a && b && a.y < b.y + b.height && b.y < a.y + a.height, `"${text}" đè nút`).toBe(false);
  }
}

test.describe("@live-ux lỗi từ test thật", () => {
  test("nút không bị thanh tab, nút nổi, toast che; S6 nói đúng khi người nhận chưa có TK", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const hungCtx = await newDevice(browser);
    await hungCtx.grantPermissions(["clipboard-read", "clipboard-write"]);
    const hung = await hungCtx.newPage();
    const slug = await createTrip(hung);

    // S2
    await hung.getByRole("button", { name: "Copy link" }).click();
    await expectToastClear(hung, "Đã copy link kèo.", [
      hung.getByRole("link", { name: "Xem trang kèo" }),
      hung.getByRole("button", { name: /gửi (vào )?Zalo/i }),
    ]);

    const khoa = await (await newDevice(browser)).newPage();
    await join(khoa, slug, "Khoa");

    // S3
    await hung.goto(`/k/${slug}`);
    await expectNotCovered(hung.getByRole("link", { name: "Chốt kèo" }));
    await expectNotCovered(hung.getByRole("link", { name: "Sửa kèo" }));

    // S6
    await hung.goto(`/k/${slug}/chot`);
    await hung.getByRole("button", { name: "Chốt kèo" }).click();
    const reopen = hung.getByRole("button", { name: "Chọn lại ngày đi" });
    await expectToastClear(hung, "Chốt kèo rồi!", [reopen]);
    await expectNotCovered(reopen);

    await hung.goto(`/k/${slug}/chi-tieu/them`);
    await hung.getByLabel("Số tiền").fill("1000000");
    await hung.getByLabel("Cho việc gì").fill("Homestay");
    await hung.getByRole("button", { name: "Lưu khoản chi" }).click();
    await hung.waitForURL(/\/chi-tieu$/);

    // S8: dòng số dư và dòng hoạt động cuối cùng.
    await expectNotCovered(hung.getByRole("link", { name: "Thêm khoản chi" }));
    await expectNotCovered(hung.getByRole("listitem").filter({ hasText: "Khoa" }).last());
    await expectNotCovered(hung.getByRole("listitem").last());

    const debt = khoa.getByRole("region", { name: "Bạn cần trả" });
    await khoa.goto(`/k/${slug}`);
    await expect(debt).toContainText("gửi Hùng · chờ Hùng nhập tài khoản");
    await expect(debt).not.toContainText("mã QR");

    await hung.goto(`/k/${slug}/tra-tien/tai-khoan`);
    await hung.getByRole("radio", { name: "MB Bank" }).click();
    await hung.getByLabel("Số tài khoản").fill("000011112222");
    await hung.getByLabel("Tên chủ tài khoản").fill("Nguyễn Văn Hùng");
    await hung.getByRole("button", { name: "Lưu tài khoản" }).click();
    await hung.waitForURL(/\/tra-tien$/);

    // S11
    await expectNotCovered(hung.getByRole("link", { name: "Nhắc 1 người chưa trả" }));

    await khoa.goto(`/k/${slug}`);
    await expect(debt).toContainText("gửi Hùng · có mã QR, chuyển trong 1 phút");

    // S10: "Đã copy" nằm trên một dòng.
    await khoa.goto(`/k/${slug}/tra-tien`);
    await khoa.getByRole("button", { name: "Copy số tiền" }).click();
    const copied = khoa.getByText("Đã copy", { exact: true });
    await expect(copied).toBeVisible();
    expect(await copied.evaluate((el) => el.getClientRects().length)).toBe(1);

    // AC-04.10: "đổi" có cả sau khi chốt. Chưa nhập TK → đổi luôn, không hỏi.
    await khoa.goto(`/k/${slug}`);
    await expect(khoa.getByText(/Bạn là\s*Khoa/)).toBeVisible();
    await khoa.getByRole("button", { name: "Không phải bạn?" }).click();
    await expect(khoa.getByRole("button", { name: "Xem mình cần trả bao nhiêu" })).toBeVisible();
    // AC-04.11: chạm được cả thẻ "Bạn là ai trong nhóm?", chọn xong ở lại S6.
    await expect(khoa.getByRole("dialog")).toBeVisible();
    // Đóng giữa chừng câu "Đây là bạn trên máy mới?" thì lần sau vẫn bắt đầu từ danh sách tên (Q5, R12).
    await khoa.getByRole("dialog").getByRole("button", { name: /Hùng/ }).click();
    await expect(khoa.getByRole("button", { name: /Đúng, mình là/ })).toBeVisible();
    await khoa.keyboard.press("Escape");
    await khoa.getByRole("button", { name: /^Bạn là ai trong nhóm\?/ }).click();
    await khoa.getByRole("dialog").getByRole("button", { name: "Khoa" }).click();
    await expect(debt).toContainText("gửi Hùng");
    await expect(khoa).toHaveURL(new RegExp(`/k/${slug}$`));

    // AC-23.7: máy không phải máy gốc, đã nhập TK → báo trước khóa 24 giờ; "Thôi" thì giữ tên.
    const other = await (await newDevice(browser)).newPage();
    await other.goto(`/k/${slug}`);
    await other.getByRole("button", { name: "Chọn tên của bạn" }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Hùng" }).click();
    await other.getByRole("button", { name: "Đúng, mình là Hùng" }).click();
    await expect(other.getByRole("button", { name: "Không phải bạn?" })).toBeVisible();
    await expect(other.getByRole("button", { name: "Sửa tên" })).toHaveCount(0); // AC-31.2
    await other.getByRole("button", { name: "Không phải bạn?" }).click();
    const warning = other.getByRole("dialog", { name: "Chọn tên khác?" });
    await expect(warning).toContainText("phải đợi 24 giờ");
    await warning.getByRole("button", { name: "Thôi" }).click();
    await expect(warning).toHaveCount(0);
    await other.reload();
    await expect(other.getByText(/Bạn là\s*Hùng/)).toBeVisible();
    await other.getByRole("button", { name: "Không phải bạn?" }).click();
    await warning.getByRole("button", { name: "Chọn tên khác" }).click();
    await expect(other.getByRole("button", { name: "Xem mình cần trả bao nhiêu" })).toBeVisible();

    // AC-23.8: máy gốc của tên Hùng không bị khóa nên đổi luôn, không hỏi.
    await hung.goto(`/k/${slug}`);
    await hung.getByRole("button", { name: "Không phải bạn?" }).click();
    await expect(hung.getByRole("button", { name: "Xem mình cần trả bao nhiêu" })).toBeVisible();
  });

  test("mạng chậm: số phiếu đổi ngay khi chạm; 'đổi' báo đang xử lý và sheet không giữ tên cũ", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const page = await (await newDevice(browser)).newPage();
    const slug = await createTrip(page);
    await page.goto(`/k/${slug}`);
    await expect(page.getByText("Bạn rủ · 1/1 đã chọn")).toBeVisible(); // ngày mình đưa ra thì coi như mình đi được
    await clearVotes(page, slug);
    await expect(page.getByText("Bạn rủ · 0/1 đã chọn")).toBeVisible();

    // Giữ Server Action lại: giao diện phải đổi trước khi server trả lời.
    let release = () => {};
    const hold = async (p: Page) => {
      const gate = new Promise<void>((resolve) => (release = resolve));
      await p.route("**/*", async (route) => {
        if (route.request().method() === "POST") await gate;
        await route.continue();
      });
    };
    const option = page.getByRole("checkbox").first();
    await hold(page);
    await option.click();
    await expect(option).toContainText("1 người chọn", { timeout: 2_000 });
    await expect(page.getByText("Bạn rủ · 1/1 đã chọn")).toBeVisible({ timeout: 2_000 });
    const saving = page.getByText("Đang lưu…");
    await expect(saving).toBeVisible();
    release();
    await expect(saving).toBeHidden();
    await expect(page.getByText(/Đã lưu lựa chọn của .+!/)).toHaveCount(0); // vote thường không hiện toast
    await expect(option).toContainText("1 người chọn");

    const guest = await (await newDevice(browser)).newPage();
    await join(guest, slug, "Khoa");
    await hold(guest);
    await guest.getByRole("button", { name: "Không phải bạn?" }).click();
    await expect(guest.getByRole("button", { name: "đang đổi…" })).toBeDisabled({ timeout: 2_000 });
    release();
    await expect(guest.getByText("Lần đầu chạm sẽ hỏi tên bạn.")).toBeVisible();
    await expect(guest.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "false");
    // AC-04.10: đổi tên trong một bước, ô tên không giữ tên cũ; chỉ gắn tên, không tự thêm lượt chọn.
    await expect(guest.getByLabel("Tên của bạn")).toHaveValue("");
    await guest.getByLabel("Tên của bạn").fill("Mai");
    await guest.getByRole("button", { name: "Vào kèo" }).click();
    await expect(guest.getByText(/Bạn là\s*Mai/)).toBeVisible();
    await expect(guest.getByRole("checkbox", { checked: true })).toHaveCount(0);
  });
});
