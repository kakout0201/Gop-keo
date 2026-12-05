import { z } from "zod";
import { nameKey } from "@/lib/domain/text";

// Zod dùng chung cho Server Action (04-contracts §1).
export const Slug = z.string().regex(/^[A-Za-z0-9]{16}$/);
export const Id = z.uuid();
export const Vnd = z.number().int().refine(Number.isSafeInteger, "Số tiền không hợp lệ");
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// Ký tự điều khiển và ký tự ẩn (zero-width, đổi chiều chữ, BOM): viết bằng chuỗi escape để file không chứa ký tự ẩn.
const INVISIBLE = new RegExp(
  "[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]",
  "g",
);

// Chuẩn hóa chữ người dùng gõ: NFC, bỏ ký tự điều khiển và ký tự ẩn, gộp khoảng trắng.
const cleanText = (min: number, max: number) =>
  z
    .string()
    .transform((s) => s.normalize("NFC").replace(INVISIBLE, "").replace(/\s+/g, " ").trim())
    .pipe(z.string().min(min).max(max));

export const MemberName = cleanText(1, 30).refine(
  (s) => nameKey(s).length > 0,
  "Tên cần có chữ hoặc số",
);
export const TripTitle = cleanText(1, 60);
export const ExpenseTitle = cleanText(1, 60);
export const PlaceName = cleanText(1, 80);
