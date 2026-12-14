# Kịch bản bug bash — Bước 18

Mục đích: tìm lỗi trên **điện thoại thật, mở trong Zalo** và kiểm chứng **8 giả định** của brief (docs/00-brief.md).
Thời gian: 2 ngày dùng bản preview, cộng 1 buổi chạy kịch bản dưới đây (khoảng 45 phút).
Người cần: chủ dự án (đóng vai Hùng, người ứng tiền) + 3–5 người thật. Nên có 1 người không rành công nghệ (vai "mẹ").

Link thử: https://gopkeo.vercel.app (hoặc link preview chủ dự án gửi). Dùng **số tiền nhỏ thật** (ví dụ 1.000 ₫) nếu
muốn thử chuyển khoản thật; không dùng số TK của người khác.

## Chuẩn bị (chủ dự án, 5 phút)
- [ ] Ít nhất 3 máy: 1 Android tầm trung, 1 iPhone, 1 máy bất kỳ. Ghi tên máy và app ngân hàng mỗi người có.
- [ ] Một nhóm Zalo thử (hoặc nhóm thật đã báo trước).
- [ ] Mở sẵn file này để ghi kết quả.

## Nhiệm vụ (giao cho người thử, **không hướng dẫn thêm**; chỉ quan sát và ghi)

| # | Ai | Nhiệm vụ nói với người thử | Quan sát / ghi lại | Giả định |
|---|---|---|---|---|
| 1 | Chủ dự án | Tạo kèo "Thử Góp Kèo" với 3 ngày, 2 chỗ; gửi link vào nhóm Zalo | Mất bao lâu; có chỗ nào khựng | — |
| 2 | Mọi người | "Mở link trong Zalo và chọn ngày bạn đi được" | Mở trong trình duyệt Zalo có trắng màn hình không; **bấm giờ** từ chạm link đến thấy kèo (M-1, mục tiêu ≤ 3 s qua 4G); số lần chạm đến khi vote xong | 2, 3 |
| 3 | Người "kiểu Tuấn" | (không nói gì thêm) | Có tự vote được trong 1–2 chạm không | 3 |
| 4 | Chủ dự án | Chốt kèo | Thẻ tóm tắt có đúng ngày, nơi, ai đi | — |
| 5 | 2 người | "Ghi lại một khoản bạn đã trả, chia cho những ai đi" (ví dụ 3 khoản: 1 khoản chia tất cả, 1 khoản chỉ vài người) | Có chọn đúng người chia không; Mai-kiểu có xem được từng khoản không | 7 |
| 6 | Chủ dự án | "Nhập tài khoản nhận tiền" | Có ngần ngại không (hỏi: "Bạn có thấy ngại khi nhập số TK vào đây không?") | 5 |
| 7 | Người nợ | "Xem bạn nợ ai bao nhiêu và trả" | Tìm ra số mình nợ không; hiểu "Vì sao bạn chuyển số này?" không | 4, 7 |
| 8 | Người nợ (Android + iPhone) | "Lưu ảnh QR rồi mở app ngân hàng quét ảnh đó" | **M-2** nút "Lưu ảnh QR" trong Zalo có tải được không; nếu không, chạm giữ ảnh có lưu được không. **M-3** app ngân hàng điền đúng số TK, tên, số tiền, nội dung không. Ghi tên app | 4 |
| 9 | Người nợ | Copy số tiền, dán vào app ngân hàng | **M-5** ra đúng "870000" (không dấu chấm, không ₫) | 4 |
| 10 | 1 người | Quét thẳng QR trên màn hình máy khác | **M-4** | — |
| 11 | Người nợ | Bấm "Mình đã chuyển…" | Có hiểu là tự đánh dấu, không phải app tự kiểm | 7 |
| 12 | Chủ dự án | "Nhắc những người chưa trả" → Copy tin → dán vào nhóm Zalo | **M-6** xuống dòng, dấu tiếng Việt, link bấm được; hỏi: "Gửi tin này có đỡ ngại hơn tự soạn không?" | 6 |
| 13 | Chủ dự án | Bấm "Chưa nhận được" cho một lần chuyển | Người trả có thấy lý do và hiểu phải làm gì | 7 |
| 14 | Người "kiểu mẹ" | Làm lại nhiệm vụ 7–9 một mình | Có cần ai giúp không; kẹt ở đâu | 4 |
| 15 | 1 người | Xóa dữ liệu trình duyệt (hoặc mở bằng trình duyệt khác), mở lại link | **M-7** được hỏi chọn lại tên và xác nhận máy mới | — |
| 16 | Người có Android nhỏ | Lướt qua mọi màn | **M-8** không tràn ngang, chữ ₫ không xuống dòng riêng | — |

## Hỏi nhanh sau buổi thử (mỗi người 1 phút)
1. Lần tới đi chơi, bạn muốn dùng link này hay bình chọn của Zalo? Vì sao? (giả định 2)
2. Phần nào khó chịu nhất: lên kèo hay đòi/trả tiền? (giả định 1)
3. Bạn có tin con số mình phải trả không? Có muốn hỏi lại ai không? (giả định 7)
4. Bạn thích chuyển gộp cho 1 người hay chuyển riêng cho từng người đã ứng? (giả định 8)

## Ghi kết quả

| Mục | Kết quả (đạt / lỗi / chưa rõ) | Máy, app | Ghi chú |
|---|---|---|---|
| M-1 … M-8 | | | |

| Giả định | Đúng / Sai / Chưa rõ | Bằng chứng |
|---|---|---|
| 1–8 | | |

**Phân loại lỗi:** P0 = mất tiền / sai số tiền / lộ số TK / trắng màn hình; P1 = không làm xong một nhiệm vụ chính;
P2 = khó hiểu nhưng vẫn làm được; P3 = góp ý giao diện. Gửi kết quả cho Claude: lỗi P0–P1 sẽ được viết test tái hiện rồi sửa.

**GATE Bước 18:** mọi story Must đạt, không còn P0–P1, checklist bảo mật (docs/qa/report.md §4) và mobile (M-1…M-8) đã tick.
