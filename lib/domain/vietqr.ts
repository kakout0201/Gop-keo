import { assertVnd } from "./money";

// Chuỗi VietQR theo chuẩn EMVCo (Napas 247), dựng ngay trên máy, không gọi dịch vụ ngoài (kiến trúc D6).
// 00 "01" · 01 "12" (QR động) · 38 (00 GUID A000000727, 01 = 00 BIN + 01 số TK, 02 QRIBFTTA) · 53 "704" · 54 số tiền
// · 58 "VN" · 62 (08 nội dung) · 63 CRC16-CCITT (poly 0x1021, init 0xFFFF) tính trên cả chuỗi kèm "6304".

export type VietQrInput = {
  bin: string; // 6 chữ số
  accountNumber: string; // 4–19 chữ số
  amountVnd: number;
  note: string; // ≤ 25 ký tự, A–Z 0–9 khoảng trắng
};

// Mọi trường đã giới hạn độ dài ở buildVietQrPayload nên luôn ≤ 99 ký tự.
function tlv(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(input)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildVietQrPayload({ bin, accountNumber, amountVnd, note }: VietQrInput): string {
  if (!/^\d{6}$/.test(bin)) throw new RangeError("BIN ngân hàng phải có 6 chữ số");
  if (!/^\d{4,19}$/.test(accountNumber)) throw new RangeError("Số tài khoản phải có 4–19 chữ số");
  assertVnd(amountVnd);
  if (amountVnd <= 0) throw new RangeError("Số tiền phải lớn hơn 0");
  if (!/^[A-Z0-9 ]{1,25}$/.test(note))
    throw new RangeError("Nội dung chỉ A–Z, 0–9, khoảng trắng, tối đa 25 ký tự");

  const merchant =
    tlv("00", "A000000727") +
    tlv("01", tlv("00", bin) + tlv("01", accountNumber)) +
    tlv("02", "QRIBFTTA");
  const body =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("38", merchant) +
    tlv("53", "704") +
    tlv("54", String(amountVnd)) +
    tlv("58", "VN") +
    tlv("62", tlv("08", note)) +
    "6304";
  return body + crc16Ccitt(body);
}
