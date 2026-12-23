# Slice 08 — "Tạo kèo mới với nhóm này" (v1.1, PRD R13, US-26)

Không đổi DB, không thêm action. Branch `slice/08-clone-members` rẽ từ `main` (độc lập slice 07).

## Phạm vi
- `lib/db/device-name.ts` `lastNameOnDevice(deviceId)`: tên gần nhất máy này đã dùng (member_devices mới nhất →
  members.display_name). Chỉ đọc, chỉ của chính máy đó.
- `getTripView`: máy chưa chọn tên ở kèo này → `viewer.suggestedName`. Đi tới `WhoAreYouSheet` (VoteBoard,
  PickNameFirst, ViewMyDebtButton) để điền sẵn ô "Tên của bạn"; đóng/mở lại vẫn về tên gợi ý.
- S6 kèo đã chốt + máy đã chọn tên: link "Tạo kèo mới với nhóm này" → `/tao?tu=<slug>`.
- `/tao?tu=`: `getTripView(tu)`; máy là thành viên → `CreateTripForm from={{ myName, others }}` (điền tên, thẻ "Rủ lại
  nhóm cũ"). Không phải thành viên → bỏ qua.

## Vì sao không "thêm sẵn" thành viên
Tạo sẵn thành viên ở kèo mới cần hàm SQL mới (đổi DB, đã loại khỏi chặng này) và sinh tên "mồ côi" chưa ai nhận.
Gợi ý tên theo máy cho cùng kết quả: mỗi người chạm link, tên của họ đã có sẵn, một chạm "Vào kèo".

## Test
- Integration `tests/integration/suggested-name.test.ts` (I-34).
- E2E `tests/e2e/clone.spec.ts` `@slice08` (AC-26.1..26.4, axe, 360 + 390).
