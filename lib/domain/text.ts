import type { Member, MemberId } from "./types";

// Bỏ dấu tiếng Việt: tách dấu (NFD), xóa dấu kết hợp, đ/Đ → d/D.
function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

// Khóa so trùng tên (PRD R1): bỏ dấu, viết thường, CHỈ giữ a–z và 0–9 ("Tuấn." = "T u a n 😀" = "tuan").
// Rỗng nghĩa là tên không có chữ hay số.
export function nameKey(name: string): string {
  return stripDiacritics(name)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

// Tên chủ tài khoản cho VietQR (PRD R8): IN HOA không dấu, chỉ A–Z và khoảng trắng, gộp khoảng trắng.
export function toBankName(name: string): string {
  return stripDiacritics(name)
    .toUpperCase()
    .replace(/[^A-Z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Chữ trên avatar (PRD R1): chữ cái đầu; trùng chữ đầu với người vào trước thì lấy 2 chữ ("Tuấn" T, "Thảo" Th).
export function initials(members: readonly Member[]): Map<MemberId, string> {
  const result = new Map<MemberId, string>();
  const used = new Set<string>();
  const sorted = [...members].sort((a, b) => a.joinOrder - b.joinOrder);
  for (const member of sorted) {
    const letters = [...member.name.trim().replace(/\s+/g, "")].filter((ch) =>
      /[\p{L}\p{N}]/u.test(ch),
    );
    const one = (letters[0] ?? "?").toLocaleUpperCase("vi");
    const two = one + (letters[1] ?? "").toLocaleLowerCase("vi");
    let pick = !used.has(nameKey(one)) ? one : two;
    if (used.has(nameKey(pick))) pick = `${one}${member.joinOrder}`;
    used.add(nameKey(pick));
    result.set(member.id, pick);
  }
  return result;
}

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function parseIsoDate(value: string): { date: Date; day: number; month: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`Ngày không hợp lệ: ${value}`);
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return { date, day: date.getUTCDate(), month: date.getUTCMonth() + 1 };
}

// "T7–CN 21–22/11", một ngày "T7 21/11", qua tháng "CN–T2 30/11–1/12".
export function formatDateRange(start: string, end: string): string {
  const a = parseIsoDate(start);
  const b = parseIsoDate(end);
  if (b.date < a.date) throw new RangeError("Ngày kết thúc trước ngày bắt đầu");
  const wa = WEEKDAY[a.date.getUTCDay()];
  const wb = WEEKDAY[b.date.getUTCDay()];
  if (start === end) return `${wa} ${a.day}/${a.month}`;
  if (a.month === b.month) return `${wa}–${wb} ${a.day}–${b.day}/${a.month}`;
  return `${wa}–${wb} ${a.day}/${a.month}–${b.day}/${b.month}`;
}

// Giờ Việt Nam (UTC+7, không đổi giờ theo mùa): "21:05 23/11".
export function formatTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new RangeError(`Thời điểm không hợp lệ: ${iso}`);
  const vn = new Date(ms + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())} ${vn.getUTCDate()}/${vn.getUTCMonth() + 1}`;
}

const NOTE_MAX = 25;

// Nội dung chuyển khoản (PRD R8, Q11): "GOPKEO <mã kèo> <TÊN NGƯỜI TRẢ>", ≤ 25 ký tự, chỉ A–Z 0–9 khoảng trắng.
// Mã kèo = chữ cái đầu của tối đa 3 từ đầu tên kèo ("Vũng Tàu 2N1Đ" → "VT2").
export function transferNote(tripTitle: string, payerName: string): string {
  const words = stripDiacritics(tripTitle)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  const code = words
    .slice(0, 3)
    .map((w) => w[0])
    .join("");
  const prefix = code ? `GOPKEO ${code}` : "GOPKEO";
  const name = toBankName(payerName);
  if (!name) return prefix;
  return `${prefix} ${name}`.slice(0, NOTE_MAX).trim();
}

// Ký tự điều khiển và ký tự ẩn (zero-width, đổi chiều chữ, BOM): viết bằng chuỗi escape để file không chứa ký tự ẩn.
export const INVISIBLE = new RegExp(
  "[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u061c\u2060-\u2069\ufeff]",
  "g",
);

// Chuẩn hóa một dòng người dùng gõ: NFC, bỏ ký tự ẩn, gộp khoảng trắng. Tab và xuống dòng thành dấu cách (dán từ bảng tính).
export const cleanLine = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\t\r\n]/g, " ")
    .replace(INVISIBLE, "")
    .replace(/\s+/g, " ")
    .trim();
