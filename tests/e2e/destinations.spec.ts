import { expect, test } from "@playwright/test";
import { expectNoSeriousA11y, newDevice, voteAndSave } from "./helpers";

// US-33: nhóm phân vân nhiều nơi. Tạo kèo hai nơi trùng ngày → chọn → chốt một lần được cả nơi đi và ngày.
test("@slice33 phân vân nhiều nơi: tạo, chọn, sửa tên nơi giữ lượt chọn, chốt", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const page = await (await newDevice(browser)).newPage();
  const pick = async (days: number[], nextMonth = true) => {
    if (nextMonth) await page.getByRole("button", { name: "Tháng sau" }).click();
    for (const d of days) {
      await page.getByRole("button", { name: new RegExp(`^Ngày ${d}/`) }).click();
    }
  };
  const main = page.locator("main:visible");

  await page.goto("/tao");
  await page.getByLabel("Tên của bạn").fill("Hùng");
  // Đã gõ nơi đi và chọn ngày rồi mới đổi sang "phân vân": không phải nhập lại (AC-33.1).
  await page.getByLabel("Tên chuyến đi").fill("Vũng Tàu");
  await pick([8, 10]);
  await page.getByRole("radio", { name: "Đang phân vân nhiều nơi" }).check();
  await expect(page.getByLabel("Nơi đi 1")).toHaveValue("Vũng Tàu");
  await page.getByRole("button", { name: "+ Thêm chỗ ở tại Vũng Tàu (không bắt buộc)" }).click();
  await page.getByLabel("Tên chỗ ở 1").fill("KS Bãi Sau");
  await page.getByRole("button", { name: "+ Thêm nơi khác" }).click();
  await expect(page.getByRole("button", { name: /Vũng Tàu 8–10\/.* · 1 chỗ ở/ })).toBeVisible(); // thẻ thu gọn
  await page.getByLabel("Nơi đi 2").fill("Đà Lạt");

  // Quên chọn ngày cho nơi thứ hai: báo đúng nơi, không mất gì đã nhập.
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await expect(page.getByText("Chọn ngày cho Đà Lạt nhé")).toBeVisible();
  await pick([9, 10], false); // lịch mở sẵn ở tháng vừa xem ở nơi trước
  await page.getByRole("button", { name: "+ Thêm chỗ ở tại Đà Lạt (không bắt buộc)" }).click();
  await page.getByLabel("Tên chỗ ở 1").fill("KS Ngàn Sao");
  await expect(page.getByText("Để trống thì kèo tên là “Vũng Tàu hay Đà Lạt”.")).toBeVisible();
  await expectNoSeriousA11y(page, page.getByRole("button", { name: "Tạo chuyến đi" }));
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await page.waitForURL(/\/chia-se$/);
  const slug = page.url().split("/k/")[1].split("/")[0];

  await page.goto(`/k/${slug}`);
  await expect(main.getByRole("heading", { name: "Bạn muốn đi đâu nè?" })).toBeVisible();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Vũng Tàu hay Đà Lạt");
  // Mỗi nơi một nhóm ngày + chỗ ở, đúng thứ tự nhập.
  await expect(main.getByRole("heading", { level: 3 })).toHaveText(["Vũng Tàu", "Đà Lạt"]);
  const inDaLat = main.getByRole("region", { name: "Đà Lạt" });
  await expect(inDaLat.getByRole("checkbox")).toHaveCount(2);
  const daLat = inDaLat.getByRole("checkbox", { name: /Đà Lạt .*9–10\// });
  await expect(daLat).toHaveAttribute("aria-checked", "true"); // người tạo coi như đã chọn
  await voteAndSave(page, () => main.getByRole("checkbox", { name: /Vũng Tàu .*8–10\// }).click());
  await voteAndSave(page, () => inDaLat.getByRole("checkbox", { name: /KS Ngàn Sao/ }).click());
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
  await expect(
    main.getByRole("region", { name: "Đà Lạt mộng mơ" }).getByRole("checkbox", { name: /KS Ngàn/ }),
  ).toHaveAttribute("aria-checked", "true");

  // Sửa lần hai trong cùng tab: nơi vừa thêm đã có người chọn, đổi tên vẫn giữ lượt chọn.
  await main.getByRole("link", { name: "Sửa kèo" }).click();
  await expect(main.getByRole("button", { name: /Đà Lạt mộng mơ 9–10\// })).toBeVisible(); // form có tên vừa đổi
  await main.getByRole("button", { name: "+ Thêm nơi khác" }).click();
  await main.getByLabel("Nơi đi 3").fill("Đà Lạt  mộng mơ");
  await pick([13], false);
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
      // Sửa dở rồi quay ra: lần sau form lấy lại đúng dữ liệu của kèo, không thiếu nơi vừa bỏ thử.
      await main.getByRole("button", { name: /Nha Trang biển xanh 13\// }).click();
      await main.getByRole("button", { name: "Bỏ nơi này" }).click();
      await main.getByRole("link", { name: "Quay lại" }).click();
      await main.getByRole("link", { name: "Sửa kèo" }).click();
      await main.getByRole("button", { name: /Nha Trang biển xanh 13\// }).click();
      await expect(main.getByLabel("Nơi đi 3")).toHaveValue("Nha Trang biển xanh");
      await main.getByRole("button", { name: "Bỏ nơi này" }).click();
    } else {
      await main.getByRole("button", { name: "+ Thêm nơi khác" }).click();
      await main.getByLabel("Nơi đi 3").fill("Nha Trang biển xanh");
      await pick([13], false);
    }
    await main.getByRole("button", { name: "Lưu thay đổi" }).click();
    await page.waitForURL(`**/k/${slug}`);
    await expect(nhaTrang).toHaveCount(toggle === "bỏ" ? 0 : 1);
  }

  await main.getByRole("link", { name: "Chốt kèo" }).click();
  await expect(main.getByRole("radio", { name: /Đà Lạt mộng mơ/ })).toBeChecked();
  // Chỉ thấy chỗ ở của nơi đang chọn; đổi nơi thì chỗ ở đổi theo (AC-33.5).
  await expect(main.getByRole("radio", { name: /KS Ngàn Sao/ })).toBeChecked();
  await expect(main.getByRole("radio", { name: /KS Bãi Sau/ })).toHaveCount(0);
  await main.getByRole("radio", { name: /Vũng Tàu/ }).check();
  await expect(main.getByRole("radio", { name: /KS Bãi Sau/ })).not.toBeChecked();
  await expect(main.getByRole("radio", { name: "Chưa chọn chỗ ở" })).toBeChecked();
  await expect(main.getByRole("radio", { name: /KS Ngàn Sao/ })).toHaveCount(0);
  await main.getByRole("radio", { name: /Đà Lạt mộng mơ/ }).check();
  await expect(main.getByRole("radio", { name: /KS Ngàn Sao/ })).toBeChecked();
  await expectNoSeriousA11y(page, main.getByRole("button", { name: "Chốt kèo" }));
  await main.getByRole("button", { name: "Chốt kèo" }).click();
  const pinned = main.getByRole("region", { name: "Kèo đã chốt" });
  await expect(pinned.getByText("Đà Lạt mộng mơ")).toBeVisible();
  await expect(pinned.getByText(/9–10\//)).toBeVisible();
  await expect(pinned.getByText("KS Ngàn Sao")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});
