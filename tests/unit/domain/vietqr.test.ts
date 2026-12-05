import jsQR from "jsqr";
import { PNG } from "pngjs";
import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { buildVietQrPayload, crc16Ccitt } from "@/lib/domain/vietqr";
import { ACCOUNT_HUNG } from "../../fixtures/vung-tau";

// Đọc chuỗi TLV thành danh sách [id, value].
function parseTlv(input: string): [string, string][] {
  const out: [string, string][] = [];
  let i = 0;
  while (i < input.length) {
    const id = input.slice(i, i + 2);
    const len = Number(input.slice(i + 2, i + 4));
    out.push([id, input.slice(i + 4, i + 4 + len)]);
    i += 4 + len;
  }
  return out;
}

const sample = () =>
  buildVietQrPayload({
    bin: ACCOUNT_HUNG.bin,
    accountNumber: ACCOUNT_HUNG.accountNumber,
    amountVnd: 870_000,
    note: "GOPKEO VT2 KHOA",
  });

describe("VietQR (kiến trúc D6)", () => {
  it("CRC16-CCITT theo vector chuẩn: '123456789' → 29B1", () => {
    expect(crc16Ccitt("123456789")).toBe("29B1");
  });

  it("đúng từng trường TLV và CRC cuối chuỗi", () => {
    const payload = sample();
    const fields = Object.fromEntries(parseTlv(payload));
    expect(fields["00"]).toBe("01");
    expect(fields["01"]).toBe("12");
    expect(fields["53"]).toBe("704");
    expect(fields["54"]).toBe("870000");
    expect(fields["58"]).toBe("VN");
    expect(Object.fromEntries(parseTlv(fields["62"]))["08"]).toBe("GOPKEO VT2 KHOA");
    const merchant = Object.fromEntries(parseTlv(fields["38"]));
    expect(merchant["00"]).toBe("A000000727");
    expect(merchant["02"]).toBe("QRIBFTTA");
    expect(Object.fromEntries(parseTlv(merchant["01"]))).toEqual({
      "00": "970422",
      "01": "000011112222",
    });
    expect(payload.slice(-8, -4)).toBe("6304");
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });

  it("vẽ thành PNG rồi đọc lại bằng máy đọc QR ra đúng chuỗi", async () => {
    const payload = sample();
    const buffer = await QRCode.toBuffer(payload, { type: "png", margin: 2, scale: 6 });
    const png = PNG.sync.read(buffer);
    const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    expect(decoded?.data).toBe(payload);
  });

  it("từ chối BIN, số TK, số tiền, nội dung sai", () => {
    const ok = { bin: "970422", accountNumber: "000011112222", amountVnd: 1_000, note: "GOPKEO X" };
    expect(() => buildVietQrPayload({ ...ok, bin: "97042" })).toThrow(RangeError);
    expect(() => buildVietQrPayload({ ...ok, accountNumber: "12a4" })).toThrow(RangeError);
    expect(() => buildVietQrPayload({ ...ok, amountVnd: 0 })).toThrow(RangeError);
    expect(() => buildVietQrPayload({ ...ok, amountVnd: 1.5 })).toThrow(RangeError);
    expect(() => buildVietQrPayload({ ...ok, note: "Gopkeo" })).toThrow(RangeError);
    expect(() => buildVietQrPayload({ ...ok, note: "A".repeat(26) })).toThrow(RangeError);
  });
});
