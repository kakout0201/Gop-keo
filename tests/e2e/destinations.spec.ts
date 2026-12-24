import { expect, test } from "@playwright/test";
import { expectNoSeriousA11y, newDevice, voteAndSave } from "./helpers";

// US-33: nhóm phân vân nhiều nơi. Tạo kèo hai nơi trùng ngày → chọn → chốt một lần được cả nơi đi và ngày.
test("@slice33 phân vân nhiều nơi: tạo, chọn, sửa tên nơi giữ lượt chọn, chốt", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const page = await (await newDevice(browser)).newPage();
  const pick = async (days: number[]) => {
    await page.getByRole("button", { name: "Tháng sau" }).click();
    for (const d of days) {
      await page.getByRole("button", { name: new RegExp(`^Ngày ${d}/`) }).click();
    }
  };
  const main = page.locator("main:visible");

  await page.goto("/tao");
  await page.getByLabel("Tên chuyến đi").fill("Đi chơi Tết");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  await page.getByRole("button", { name: "Nhóm đang phân vân nhiều nơi?" }).click();
  await page.getByLabel("Nơi đi 1").fill("Vũng Tàu");
  await pick([8, 9, 10]);
  await page.getByRole("button", { name: "+ Thêm nơi khác" }).click();
  await expect(page.getByRole("button", { name: /Vũng Tàu 8–10\// })).toBeVisible(); // thẻ thu gọn
  await page.getByLabel("Nơi đi 2").fill("Đà Lạt");

  // Quên chọn ngày cho nơi thứ hai: báo đúng nơi, không mất gì đã nhập.
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await expect(page.getByText("Chọn ngày cho Đà Lạt nhé")).toBeVisible();
  await pick([9, 10]);
  await page.getByRole("button", { name: "+ Thêm chỗ ở (không bắt buộc)" }).click();
  await page.getByLabel("Tên chỗ ở 1").fill("Homestay Biển Xanh (Vũng Tàu)");
  await expectNoSeriousA11y(page, page.getByRole("button", { name: "Tạo chuyến đi" }));
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const slug = page.url().split("/k/")[1].split("/")[0];

  await page.goto(`/k/${slug}`);
  await expect(main.getByRole("heading", { name: "Bạn muốn đi đâu nè?" })).toBeVisible();
  const daLat = main.getByRole("checkbox", { name: /Đà Lạt .*9–10\// });
  await voteAndSave(page, () => daLat.click());
  await expect(daLat).toHaveAttribute("aria-checked", "true");
  await expectNoSeriousA11y(page, daLat);

  // Đổi tên nơi đi: lượt chọn vẫn còn.
  await main.getByRole("link", { name: "Sửa kèo" }).click();
  await main.getByRole("button", { name: /Đà Lạt 9–10\// }).click();
  await main.getByLabel("Nơi đi 2").fill("Đà Lạt mộng mơ");
  await main.getByRole("button", { name: "Lưu thay đổi" }).click();
  await page.waitForURL(`**/k/${slug}`);
  await expect(main.getByRole("checkbox", { name: /Đà Lạt mộng mơ/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // Sửa lần hai trong cùng tab: nơi vừa thêm đã có người chọn, đổi tên vẫn giữ lượt chọn.
  await main.getByRole("link", { name: "Sửa kèo" }).click();
  await main.getByRole("button", { name: "+ Thêm nơi khác" }).click();
  await main.getByLabel("Nơi đi 3").fill("Đà Lạt  mộng mơ");
  await pick([13]);
  await main.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(main.getByText(/bị ghi hai lần, bạn gộp ngày vào một chỗ nhé/)).toBeVisible();
  await main.getByLabel("Nơi đi 3").fill("Nha Trang");
  await main.getByRole("button", { name: "Lưu thay đổi" }).click();
  await page.waitForURL(`**/k/${slug}`);
  await voteAndSave(page, () => main.getByRole("checkbox", { name: /Nha Trang/ }).click());
  await main.getByRole("link", { name: "Sửa kèo" }).click();
  await main.getByRole("button", { name: /Nha Trang 13\// }).click();
  await main.getByLabel("Nơi đi 3").fill("Nha Trang biển xanh");
  await main.getByRole("button", { name: "Lưu thay đổi" }).click();
  await page.waitForURL(`**/k/${slug}`);
  const nhaTrang = main.getByRole("checkbox", { name: /Nha Trang biển xanh/ });
  await expect(nhaTrang).toHaveAttribute("aria-checked", "true");
  // Bỏ rồi thêm lại đúng ngày cũ: id của lựa chọn đã xóa không được gửi lại.
  for (const toggle of ["bỏ", "thêm lại"]) {
    await main.getByRole("link", { name: "Sửa kèo" }).click();
    if (toggle === "bỏ") {
      // Lần trước chỉ đổi tên nên form còn mở đúng nơi này.
      await expect(main.getByLabel("Nơi đi 3")).toHaveValue("Nha Trang biển xanh");
      await main.getByRole("button", { name: "Bỏ nơi này" }).click();
    } else {
      await main.getByRole("button", { name: "+ Thêm nơi khác" }).click();
      await main.getByLabel("Nơi đi 3").fill("Nha Trang biển xanh");
      await pick([13]);
    }
    await main.getByRole("button", { name: "Lưu thay đổi" }).click();
    await page.waitForURL(`**/k/${slug}`);
    await expect(nhaTrang).toHaveCount(toggle === "bỏ" ? 0 : 1);
  }

  await main.getByRole("link", { name: "Chốt kèo" }).click();
  await expect(main.getByRole("radio", { name: /Đà Lạt mộng mơ/ })).toBeChecked();
  await expect(main.getByRole("radio", { name: "Chưa chọn chỗ ở" })).toBeChecked();
  await expectNoSeriousA11y(page, main.getByRole("button", { name: "Chốt kèo" }));
  await main.getByRole("button", { name: "Chốt kèo" }).click();
  const pinned = main.getByRole("region", { name: "Kèo đã chốt" });
  await expect(pinned.getByText("Đà Lạt mộng mơ")).toBeVisible();
  await expect(pinned.getByText(/9–10\//)).toBeVisible();
  await expect(pinned.getByText("Homestay")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});
