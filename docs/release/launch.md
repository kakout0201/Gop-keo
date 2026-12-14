# Ra mắt — Bước 20

Ba mẫu dưới đây để chủ dự án copy vào Zalo. Thay `<link>` bằng link production (docs/release/deploy-checklist.md).

## 1. Tin giới thiệu (gửi vào nhóm Zalo)

> Mọi người ơi, mình làm một web nhỏ tên **Góp Kèo** để lên kèo đi chơi và chia tiền cho đỡ rối 😄
> • Vote ngày và chỗ bằng 1 chạm, không cần đăng ký
> • Ghi ai ứng tiền khoản nào, app tự tính mỗi người chuyển cho ai bao nhiêu
> • Mỗi người có mã QR ngân hàng điền sẵn số tiền, quét là trả xong
> Chuyến tới nhóm mình thử luôn nhé: <link>
> Thấy lỗi hay chỗ nào khó dùng thì nhắn mình theo mẫu bên dưới, mình sửa liền.

## 2. Mẫu báo lỗi (ghim trong nhóm hoặc gửi kèm)

> 🐞 Báo lỗi Góp Kèo
> 1. Bạn đang làm gì? (ví dụ: bấm "Lưu ảnh QR")
> 2. Chuyện gì xảy ra? (ví dụ: không thấy ảnh trong máy)
> 3. Máy gì, mở bằng Zalo hay trình duyệt? (ví dụ: Samsung A54, mở trong Zalo)
> 4. Ảnh chụp màn hình nếu được — **che số tài khoản trước khi gửi**

## 3. Phiếu hỏi sau chuyến đi (gửi 1–2 ngày sau khi về)
Mỗi câu chọn một đáp án; mất khoảng 2 phút. Có thể làm bằng bình chọn Zalo hoặc Google Form.

| # | Câu hỏi | Đáp án | Kiểm chứng |
|---|---|---|---|
| 1 | Với bạn, phần nào phiền hơn khi đi chơi nhóm? | Lên kèo / Chia và đòi tiền / Như nhau | Giả định 1 |
| 2 | Lần tới bạn muốn lên kèo bằng? | Link Góp Kèo / Bình chọn Zalo / Sao cũng được | Giả định 2 |
| 3 | Vote ngày có dễ không? | Làm được ngay / Phải hỏi người khác / Không làm được | Giả định 3 |
| 4 | Bạn tự quét QR trả tiền được không? | Tự làm được / Cần người giúp / Không trả qua QR | Giả định 4 |
| 5 | (Người ứng tiền) Bạn có ngại nhập số TK vào link không? | Không ngại / Hơi ngại / Rất ngại | Giả định 5 |
| 6 | (Người ứng tiền) Tin nhắc soạn sẵn có làm bạn đỡ ngại đòi tiền không? | Đỡ hơn nhiều / Như tự nhắc / Không dùng | Giả định 6 |
| 7 | Bạn có thắc mắc lại số tiền mình phải trả không? | Không / Có, đã hỏi lại / Có nhưng không hỏi | Giả định 7, chỉ số "0 lần thắc mắc" |
| 8 | Bạn thích kiểu chuyển nào? | Gộp cho 1 người / Chuyển riêng từng người ứng | Giả định 8 |
| 9 | Bạn trả xong sau bao lâu kể từ lúc có mã QR? | Trong ngày / 1–2 ngày / Lâu hơn / Chưa trả | Chỉ số "≥ 5/6 trả trong 48 giờ" |
| 10 | Bạn có muốn tự tạo kèo bằng Góp Kèo cho nhóm khác không? | Có / Có thể / Không | Chỉ số "người khác tự tạo kèo" |

## 4. Chủ dự án ghi lại sau chuyến đi (đối chiếu chỉ số thành công của brief)
| Chỉ số | Mục tiêu | Thực tế |
|---|---|---|
| Thời gian từ tạo kèo đến chốt | ≤ 2 ngày | |
| Số người đã vote | ≥ 6/7 | |
| Số lần người tạo phải nhắc vote | ≤ 1 | |
| Người nợ trả đủ trong 48 giờ bằng QR | ≥ 5/6 | |
| Số lần có người thắc mắc lại số tiền | 0 | |
| Có người khác tự tạo kèo trong 1 tháng | ≥ 1 | |
| Mở link từ Zalo (Android tầm trung, 4G) | ≤ 3 giây | |

Gửi bảng này và kết quả phiếu hỏi cho Claude: sẽ gom thành backlog v1.1 và chốt trạng thái 8 giả định trong STATUS.
