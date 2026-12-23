# Slice 09 — "Ảnh tổng kết kèo" (v1.1, PRD R14, US-27)

Không đổi DB, không thêm action, không thêm thư viện. Branch `slice/09-summary-image` rẽ từ `main`.

## Phạm vi
- `lib/view/summary-image.ts` (thuần): `summaryData(view, nowIso)` lọc sẵn chữ cần vẽ (không số TK/link/slug);
  `summaryLayout(data)` tính vị trí dọc, cao tối thiểu 3:4, dòng "Lập lúc…" ở đáy.
- `components/SummaryImage.tsx`: nút "Ảnh tổng kết" → `BottomSheet`; vẽ canvas 2x sau `document.fonts.ready` bằng
  font của `body` (Nunito từ next/font); `<img>` data URL + `<a download>` "Lưu ảnh".
- S8 `app/k/[slug]/chi-tieu/page.tsx`: hiện dưới "Số dư từng người" khi có khoản chi. (S11 không thêm: một chỗ là đủ.)

## Test
- Unit `tests/unit/summary-image.test.ts` (AC-27.2, AC-27.3, bố cục).
- E2E `tests/e2e/expenses.spec.ts` `@slice09` (AC-27.1, AC-27.4: chữ ký PNG, ảnh dọc, không tràn ngang, axe; 360 + 390).
