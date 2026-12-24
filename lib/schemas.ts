import { z } from "zod";
import { nameKey } from "@/lib/domain/text";

// Zod dùng chung cho Server Action (04-contracts §1).
export const Slug = z.string().regex(/^[A-Za-z0-9]{16}$/);
export const Id = z.uuid();
export const Vnd = z
  .number("Số tiền không hợp lệ")
  .int("Số tiền không hợp lệ")
  .refine(Number.isSafeInteger, "Số tiền không hợp lệ");
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// Ký tự điều khiển và ký tự ẩn (zero-width, đổi chiều chữ, BOM): viết bằng chuỗi escape để file không chứa ký tự ẩn.
const INVISIBLE = new RegExp(
  "[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u061c\u2060-\u2069\ufeff]",
  "g",
);

// Chuẩn hóa chữ người dùng gõ: NFC, bỏ ký tự điều khiển và ký tự ẩn, gộp khoảng trắng.
// label vào câu lỗi: câu mặc định của Zod là tiếng Anh và hiện thẳng dưới ô nhập.
const cleanText = (label: string, max: number) =>
  z
    .string()
    .transform((s) => s.normalize("NFC").replace(INVISIBLE, "").replace(/\s+/g, " ").trim())
    .pipe(
      z.string().min(1, `${label} không được để trống`).max(max, `${label} tối đa ${max} ký tự`),
    );

export const MemberName = cleanText("Tên của bạn", 30).refine(
  (s) => nameKey(s).length > 0,
  "Tên cần có chữ hoặc số",
);
export const TripTitle = cleanText("Tên kèo", 60);
export const ExpenseTitle = cleanText("Tên khoản chi", 60);
export const PlaceName = cleanText("Tên chỗ ở", 80);
export const Destination = cleanText("Tên nơi đi", 40);

// Ghi chú nhiều dòng: giữ xuống dòng, tối đa một dòng trống liền nhau. Trống → null.
const multiline = (max: number) =>
  z
    .string()
    .transform((s) =>
      s
        .normalize("NFC")
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => line.replace(/\t/g, " ").replace(INVISIBLE, "").trimEnd())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    )
    .pipe(z.string().max(max, `Ghi chú tối đa ${max} ký tự`))
    .transform((s) => s || null);

// Link chỉ nhận https. Trống → null.
const httpsUrl = (label: string) => {
  const error = `${label} cần bắt đầu bằng https://`;
  return z
    .string()
    .transform((s) => s.replace(INVISIBLE, "").trim() || null)
    .pipe(
      z
        .url({ protocol: /^https$/, error })
        .startsWith("https://", error)
        .max(500, `${label} tối đa 500 ký tự`)
        .nullable(),
    );
};

export const PinnedNote = multiline(500); // R17
export const PhotoAlbumUrl = httpsUrl("Link ảnh");
export const PlanTitle = cleanText("Tên hoạt động", 80); // R18
export const PlanNote = multiline(300);
export const PlanUrl = httpsUrl("Link");
