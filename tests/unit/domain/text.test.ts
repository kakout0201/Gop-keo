import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { findBank, isKnownBankBin, BANKS } from "@/lib/domain/banks";
import {
  formatDateRange,
  formatTime,
  initials,
  nameKey,
  toBankName,
  transferNote,
} from "@/lib/domain/text";
import { MEMBERS } from "../../fixtures/vung-tau";

describe("nameKey (PRD R1)", () => {
  it("các biến thể của Tuấn cùng khóa 'tuan'", () => {
    for (const name of ["Tuấn", "tuan", " TUẤN ", "Tuấn.", "T.u.a.n 😀", "tu an", "Tu​ấn"]) {
      expect(nameKey(name), name).toBe("tuan");
    }
  });
  it("đ → d, giữ số", () => {
    expect(nameKey("Đạt")).toBe("dat");
    expect(nameKey("Nam2")).toBe("nam2");
  });
  it("tên không có chữ hay số → rỗng", () => {
    for (const name of ["😀", "...", "   "]) expect(nameKey(name)).toBe("");
  });
  it("chỉ ra [a-z0-9], không dài hơn tên", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), (name) => {
        const key = nameKey(name);
        expect(key).toMatch(/^[a-z0-9]*$/);
        expect(key.length).toBeLessThanOrEqual(name.normalize("NFD").length);
      }),
    );
  });
});

describe("toBankName (PRD R8)", () => {
  it("IN HOA không dấu, gộp khoảng trắng", () => {
    expect(toBankName("Nguyễn Văn Hùng")).toBe("NGUYEN VAN HUNG");
    expect(toBankName("Đỗ  Thị   Ánh")).toBe("DO THI ANH");
    expect(toBankName("  lê.văn-an  ")).toBe("LE VAN AN");
  });
});

describe("initials", () => {
  it("Tuấn 'T', Thảo 'Th' (trùng chữ đầu → 2 chữ)", () => {
    const map = initials(MEMBERS);
    expect(map.get("hung")).toBe("H");
    expect(map.get("tuan")).toBe("T");
    expect(map.get("thao")).toBe("Th");
    expect(map.get("khoa")).toBe("K");
  });
  it("trùng cả 2 chữ → thêm số thứ tự", () => {
    const map = initials([
      { id: "a", name: "Thu", joinOrder: 1 },
      { id: "b", name: "Thảo", joinOrder: 2 },
      { id: "c", name: "Thanh", joinOrder: 3 },
    ]);
    expect([...map.values()]).toEqual(["T", "Th", "T3"]);
  });
});

describe("formatDateRange / formatTime", () => {
  it("T7–CN trong tháng, một ngày, qua tháng", () => {
    expect(formatDateRange("2026-11-21", "2026-11-22")).toBe("T7–CN 21–22/11");
    expect(formatDateRange("2026-11-14", "2026-11-14")).toBe("T7 14/11");
    // 30/11/2026 là thứ Hai.
    expect(formatDateRange("2026-11-30", "2026-12-01")).toBe("T2–T3 30/11–1/12");
  });
  it("từ chối ngày sai", () => {
    expect(() => formatDateRange("2026-11-22", "2026-11-21")).toThrow(RangeError);
    expect(() => formatDateRange("22/11/2026", "2026-11-21")).toThrow(RangeError);
  });
  it("giờ Việt Nam UTC+7", () => {
    expect(formatTime("2026-11-23T14:05:00.000Z")).toBe("21:05 23/11");
    expect(formatTime("2026-11-30T18:30:00.000Z")).toBe("01:30 1/12");
    expect(() => formatTime("hôm qua")).toThrow(RangeError);
  });
});

describe("transferNote (Q11)", () => {
  it("GOPKEO VT2 KHOA", () => {
    expect(transferNote("Vũng Tàu 2N1Đ", "Khoa")).toBe("GOPKEO VT2 KHOA");
  });
  it("tối đa 25 ký tự, chỉ A–Z 0–9 khoảng trắng", () => {
    const note = transferNote("Đà Lạt cuối tuần nè!!", "Nguyễn Hoàng Bảo Ngọc Anh");
    expect(note.length).toBeLessThanOrEqual(25);
    expect(note).toMatch(/^[A-Z0-9 ]+$/);
    expect(note.startsWith("GOPKEO DLC ")).toBe(true);
  });
  it("tên kèo không có chữ → chỉ GOPKEO + tên", () => {
    expect(transferNote("🎉🎉", "Mai")).toBe("GOPKEO MAI");
    expect(transferNote("Đi biển", "😀")).toBe("GOPKEO DB");
  });
});

describe("banks", () => {
  it("có MB Bank 970422, BIN 6 chữ số, không trùng", () => {
    expect(findBank("970422")?.shortName).toBe("MB Bank");
    expect(isKnownBankBin("000000")).toBe(false);
    expect(BANKS.every((b) => /^\d{6}$/.test(b.bin))).toBe(true);
    expect(new Set(BANKS.map((b) => b.bin)).size).toBe(BANKS.length);
  });
});

describe("initials — tên đặc biệt", () => {
  it("tên không có chữ → '?'; tên 1 chữ cái trùng → giữ 1 chữ rồi thêm số", () => {
    const map = initials([
      { id: "a", name: "😀", joinOrder: 1 },
      { id: "b", name: "A", joinOrder: 2 },
      { id: "c", name: "A", joinOrder: 3 },
    ]);
    expect([...map.values()]).toEqual(["?", "A", "A3"]);
  });
});
