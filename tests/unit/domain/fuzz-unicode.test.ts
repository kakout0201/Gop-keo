import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nameKey, toBankName, transferNote } from "@/lib/domain/text";
import { buildVietQrPayload, crc16Ccitt } from "@/lib/domain/vietqr";

// Fuzz tiếng Việt (Chặng 4, v1.1): NFC/NFD, Đ/đ, ký tự ẩn, emoji, tên rất dài/ngắn → chuỗi ngân hàng luôn hợp lệ.
const RUNS = 5_000;

// Bể ký tự "khó": chữ có dấu dựng sẵn, dấu kết hợp rời, Đ/đ, khoảng trắng lạ, ký tự ẩn/định hướng, emoji, số, ký hiệu.
const POOL = [
  ..."aăâbcdđeêghiklmnoôơpqrstuưvxyAĂÂBCDĐEÊGHIKLMNOÔƠPQRSTUƯVXY0123456789",
  ..."áàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ",
  ..."ÁÀẢÃẠẤẦẨẪẬẮẰẲẴẶÉÈẺẼẸẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌỐỒỔỖỘỚỜỞỠỢÚÙỦŨỤỨỪỬỮỰÝỲỶỸỴ",
  ..." .,-_'\"/\\()!?@#&*+=:;~`|<>[]{}%$^",
  "̀",
  "́",
  "̃",
  "̉",
  "̣",
  "̂",
  "̆",
  "̛", // dấu kết hợp
  " ",
  " ",
  "　",
  "\t",
  "\n", // khoảng trắng lạ
  "​",
  "‌",
  "‍",
  "⁠",
  "﻿",
  "‮",
  "‭",
  " ", // ký tự ẩn / định hướng
  "😀",
  "🌸",
  "👨‍👩‍👧",
  "🇻🇳",
  "ß",
  "ﬁ",
  "Ⅻ",
  "Ａ",
  "中",
  "ع",
];
const viText = (maxLength: number) =>
  fc.array(fc.constantFrom(...POOL), { maxLength }).map((cs) => cs.join(""));

const BANK = /^(?:[A-Z]+(?: [A-Z]+)*)?$/;
const NOTE = /^GOPKEO(?: [A-Z0-9]+)*$/;

describe("fuzz Unicode — tên chủ TK, nội dung CK, VietQR", () => {
  it("toBankName: chỉ A–Z và một khoảng trắng giữa từ; NFC = NFD; chạy lại không đổi", () => {
    fc.assert(
      fc.property(viText(200), (s) => {
        const out = toBankName(s);
        expect(out).toMatch(BANK);
        expect(toBankName(s.normalize("NFD"))).toBe(out);
        expect(toBankName(s.normalize("NFC"))).toBe(out);
        expect(toBankName(out)).toBe(out);
      }),
      { numRuns: RUNS },
    );
  });

  it("nameKey: chỉ a–z 0–9; NFC = NFD; 'Đ' = 'd'", () => {
    fc.assert(
      fc.property(viText(60), (s) => {
        const k = nameKey(s);
        expect(k).toMatch(/^[a-z0-9]*$/);
        expect(nameKey(s.normalize("NFD"))).toBe(k);
      }),
      { numRuns: RUNS },
    );
    expect(nameKey("Đạt")).toBe(nameKey("dat"));
  });

  it("transferNote: ≤ 25 ký tự, bắt đầu GOPKEO, chỉ A–Z 0–9 một khoảng trắng; NFC = NFD", () => {
    fc.assert(
      fc.property(viText(80), viText(60), (title, payer) => {
        const note = transferNote(title, payer);
        expect(note.length).toBeLessThanOrEqual(25);
        expect(note).toMatch(NOTE);
        expect(transferNote(title.normalize("NFD"), payer.normalize("NFD"))).toBe(note);
      }),
      { numRuns: RUNS },
    );
  });

  it("buildVietQrPayload với nội dung từ transferNote: không ném lỗi, TLV đọc lại đúng, CRC khớp", () => {
    const digits = (min: number, max: number) =>
      fc
        .array(fc.constantFrom(..."0123456789"), { minLength: min, maxLength: max })
        .map((d) => d.join(""));
    fc.assert(
      fc.property(
        digits(6, 6),
        digits(4, 19),
        fc.integer({ min: 1, max: 9_999_999_999 }),
        viText(80),
        viText(60),
        (bin, account, amount, title, payer) => {
          const note = transferNote(title, payer);
          const payload = buildVietQrPayload({
            bin,
            accountNumber: account,
            amountVnd: amount,
            note,
          });
          const fields = readTlv(payload.slice(0, -8));
          expect(payload.slice(-8, -4)).toBe("6304");
          expect(fields.get("54")).toBe(String(amount));
          expect(readTlv(fields.get("62")!).get("08")).toBe(note);
          const merchant = readTlv(readTlv(fields.get("38")!).get("01")!);
          expect(merchant.get("00")).toBe(bin);
          expect(merchant.get("01")).toBe(account);
          expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
          expect(payload).toMatch(/^[\x20-\x7e]+$/); // chỉ ASCII in được
        },
      ),
      { numRuns: RUNS },
    );
  });
});

// Đọc TLV EMVCo (id 2 ký tự, độ dài 2 chữ số).
function readTlv(s: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    expect(Number.isInteger(len)).toBe(true);
    out.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  expect(i).toBe(s.length);
  return out;
}
