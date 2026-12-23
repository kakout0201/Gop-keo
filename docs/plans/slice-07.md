# Slice 07 — "Nhập số riêng" (v1.1, PRD R3a)

GATE v1.1 đã duyệt (2026-12-19) theo phản biện trong `v1.1-proposal.md`: chỉ một chế độ "Nhập số riêng", không có
"chia theo phần".

## Phạm vi
- Domain: `splitWithFixed` trong `lib/domain/split.ts` (gọi lại `splitEqual` cho phần còn lại). Ca người dùng sửa được
  trả `{ error }` (câu R3a); đầu vào sai ném `RangeError`. Test: ví dụ + `fast-check` 2.000 ca, 100% nhánh.
- DB: migration `20261219135211_expense_fixed_shares.sql` — `expense_shares.fixed boolean not null default false`;
  thay thân `app_create_expense`, `app_update_expense` (đọc `coalesce((x->>'fixed')::boolean, false)`),
  `app_expense_snapshot` (share có `fixed`), `app_expense_current` (thêm `fixedShares`). Chữ ký giữ nguyên, quyền
  EXECUTE giữ nguyên. Kiểm `Σ phần chia = p_amount_vnd` trong hai hàm ghi → `VALIDATION` trước mọi lệnh ghi; index
  `member_devices (device_id, created_at desc)` cho gợi ý tên R13 (chủ dự án duyệt ở Đợt 2). **Chỉ áp ở Supabase local; `db push` do chủ dự án quyết khi merge.**
- Action: `fixedShares` trong Zod (refine: trong danh sách chia, không trùng), lỗi R3a → `VALIDATION` sau kiểm quyền.
  Không có action mới nên ma trận quyền không thêm dòng; IDOR có I-33.
- View: `load-trip` đọc `fixed`; `toSnapshot` đọc `fixed`; lịch sử thêm dòng "Số riêng của X: a → b".
- UI S7: nút "Có người trả số riêng?" dưới chip; mở ra mỗi người được chia một ô (trống = chia đều); xem trước
  "Số riêng: …" + "Còn lại chia đều cho n người"; lỗi ở ô "Chia cho ai?". Form sửa mở sẵn khi có số riêng.

## Test
- Unit: `tests/unit/domain/split-fixed.test.ts`, `tests/unit/expense-text.test.ts` (lịch sử).
- Integration: `tests/integration/fixed-shares.test.ts` (I-30..I-33), `expense-sql.test.ts` (I-35).
- E2E: `@slice07` trong `tests/e2e/expenses.spec.ts` (AC-09.6..09.8, axe, 360 + 390).

## Không làm
- "Chia theo phần" (trọng số), nhập phần trăm. Câu một dòng ở S8 vẫn dùng `perPersonText` (người có số khác hiện
  kèm số).
