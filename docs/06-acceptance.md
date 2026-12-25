# Tiêu chí nghiệm thu — Góp Kèo v1 (Given / When / Then)

Trạng thái: Bước 7, chờ GATE. Mỗi story Must phải đạt hết tiêu chí của nó trước GATE Bước 18.
Dữ liệu mẫu: [05-test-plan.md §7](05-test-plan.md). "Máy A/B/C" = các trình duyệt/điện thoại khác nhau.
Mã AC-xx.y ứng với US-xx trong [01-prd.md](01-prd.md). Màn hình theo [design/screens/](design/screens/).

## A. Chốt kèo

### US-01 Tạo kèo
- **AC-01.1** Given tôi mở trang chủ lần đầu, When tôi bấm "Tạo chuyến đi", nhập "Vũng Tàu 2N1Đ", tên "Hùng",
  chạm 14, 15, 21, 22, 28, 29/11/2026 và bấm "Tạo chuyến đi", Then tôi tới S2, kèo có 3 lựa chọn ngày
  "T7–CN 14–15/11", "T7–CN 21–22/11", "T7–CN 28–29/11", và tôi là thành viên "Hùng" (người tạo), đã chọn cả 3 ngày
  ("Bạn rủ · 1/1 đã chọn"); không ngày nào có "★ Nhiều người chọn nhất".
- **AC-01.2** Given lịch ở S1, When tôi chạm ngày đã qua, Then ngày đó không chọn được.
- **AC-01.3** Given tôi chạm 30/11, chuyển sang tháng 12 rồi chạm 1/12, Then có một lựa chọn "T2–T3 30/11–1/12" (G12).
- **AC-01.4** Given tôi thêm chỗ "Homestay Biển Xanh" giá 2.800.000, When tạo kèo, Then S3 hiện
  "Homestay Biển Xanh · 2.800.000 ₫/đêm". Link chỗ bắt đầu bằng `http://` hoặc `javascript:` bị từ chối.
- **AC-01.5** Given tên kèo để trống hoặc chưa chọn ngày nào, When bấm "Tạo chuyến đi", Then báo ngay
  dưới ô ("Tên chuyến đi không được để trống"), dữ liệu đã nhập giữ nguyên.
- **AC-01.10 [v1.5]** "Đi nhiều ngày": chạm 14 rồi 19 → cả dải 14–19 sáng lên, danh sách ghi "T2–T7 14–19/12 · 6 ngày". "Đi trong ngày": chạm 16 rồi 17 →
  hai lựa chọn riêng. Ngày về cách ngày đi quá 14 ngày → tính là lựa chọn khác và có câu báo. Bấm "Bỏ" ở danh sách thì bỏ đúng lựa chọn đó.
- **AC-01.11 [v1.5]** `/tao` có nút `<` về trang chủ. Máy đã từng chọn tên → "Tên của bạn" điền sẵn, có "Sửa nếu không phải bạn".
- **AC-01.6** Given mạng lỗi khi gửi, Then hiện banner lỗi + "Thử lại", không tạo kèo trùng khi bấm lại.
- **AC-01.7** Given giá chỗ để trống, "0" hay "000", Then tạo được kèo và không màn nào hiện "0 ₫/đêm"; giá từ 1 đến
  999 → báo "Giá chỗ ở tối thiểu 1.000 ₫". Gõ toàn số 0 rồi rời ô thì ô tự xóa trắng. Ô giá có gợi ý số tiền như AC-09.9.
- **AC-01.8** Given trang chưa chạy xong JS, Then nút "Tạo chuyến đi" / "Lưu thay đổi" khóa.
- **AC-01.9** Given giá "2800k" hay "2tr8", Then ô tự đổi thành 2.800.000; giá không đọc được, hoặc chỗ có giá/link mà chưa có
  tên → báo lỗi, không lưu nhầm và không âm thầm bỏ chỗ. Bấm "Tạo chuyến đi" hai lần liền chỉ tạo một kèo.
- **AC-01.12 [v1.5.1]** Given ở cuối form `/tao` hay `/sua` mà có ô thiếu hoặc sai ở phía trên, When bấm lưu, Then các ô đó viền đỏ
  (`aria-invalid`), trang tự cuộn tới ô sai đầu tiên và đặt con trỏ vào đó; sửa ô nào thì ô đó hết viền đỏ. Nơi đi có ô sai đang thu gọn thì
  tự mở.

### US-02 Chia sẻ link
- **AC-02.1** Given vừa tạo kèo, When ở S2, Then thấy tin mời "Hùng rủ đi Vũng Tàu 2N1Đ nè! Chạm link chọn
  ngày bạn đi được, không cần đăng ký: {link}" và nút "Copy link".
- **AC-02.2** When bấm "Gửi vào Zalo" trên điện thoại có chia sẻ hệ thống, Then bảng chia sẻ mở với tin mời;
  máy không có thì nút là "Copy tin mời gửi Zalo", tin được copy và báo "Đã copy".
- **AC-02.3** Given kèo có thêm Linh, Tuấn, Mai, Then S2 hiện avatar và "Trong kèo đã có thêm 3 người". Chưa có ai thì hiện "Đã có bạn (Hùng) ·
  Gửi link để mọi người vào chọn ngày nhé!".
- **AC-02.4** When chạm "Vui vẻ" / "Lịch sự" / "Ngắn gọn" ở S2, Then tin mời đổi theo mẫu R11 ("Lịch sự" không có "nè/nha"),
  sửa được trước khi gửi; gửi hay copy đúng chữ đang hiện.
- **AC-02.5** Given tin mời không còn link kèo (bị xóa hoặc có chữ dính liền sau link), Then hiện câu nhắc và nút "Chèn lại link
  kèo"; bấm gửi/copy luôn thì link tự nối vào cuối, ô tin hiện đúng chữ đã gửi.
- **AC-02.6** Given đã tự sửa tin, When chạm mẫu khác, Then hiện "Đã thay tin bạn vừa sửa." và nút "Lấy lại tin đã sửa" trả về
  nguyên văn cùng mẫu cũ, kể cả khi đã chạm thử thêm mẫu khác. [v1.5.1] Gõ tiếp vào ô tin thì câu này mất, để không ghi đè chữ vừa gõ.
- **AC-02.8 [v1.5]** Given đã sửa hoặc xóa trắng tin mời, When chạm lại đúng mẫu đang chọn, Then câu mẫu trở lại (tin đã sửa vẫn lấy lại
  được như AC-02.6). Ở 360px, 3 mẫu nằm trên một hàng.
- **AC-02.9 [v1.5.1]** Given kèo tên "Đi Đà Lạt" (viết hoa hay thường, có emoji đứng đầu thì giữ emoji), Then tin mời "Vui vẻ" ghi "Hùng rủ đi Đà Lạt nè!", tiêu đề trang ghi
  "Hùng rủ đi Đà Lạt", ảnh xem trước link cũng không lặp chữ "đi".
- **AC-02.7** Toast ở mọi màn hiện ngay dưới phần tiêu đề, không che `<h1>` (kể cả tên kèo nhiều dòng) và không chặn chạm. Báo
  "Chốt kèo rồi!" nằm trong trang, trên thẻ ghim, không che ngày vừa chốt.

### US-03 Mở link không cần nhập gì
- **AC-03.1** Given máy B chưa từng mở Góp Kèo, When mở link trong trình duyệt Zalo, Then thấy tên kèo,
  "4/7 người đã chọn · bạn chưa chọn", các lựa chọn, "N người chọn" / "Chưa ai chọn", avatar người chọn, "★ Nhiều người chọn nhất",
  mà không phải nhập gì; máy B **chưa** được đặt cookie.
- **AC-03.2** Given trang có dữ liệu mẫu, When mở qua 4G trên Android tầm trung, Then nội dung chính hiện
  ≤ 3 giây (đo LCP).
- **AC-03.3** Given link sai một ký tự, Then trang "Không tìm thấy kèo này. Kiểm tra lại link trong Zalo."

### US-04 Vote 1–2 chạm
- **AC-04.1** Given máy B chưa chọn tên, When chạm "T7–CN 21–22/11", Then sheet "Bạn là ai trong nhóm?"
  mở với chip tên đã có và "Chưa thấy tên mình?".
- **AC-04.2** When tôi chạm "Tuấn" (hoặc gõ "Tuấn" rồi "Vào kèo"), Then sheet đóng, phiếu cho 21–22/11
  được lưu, toast "Đã lưu lựa chọn của Tuấn!", dòng đầu đổi thành "5/7 người đã chọn · bạn đã chọn", và có
  dòng "Bạn là Tuấn · Sửa tên · Không phải bạn?".
- **AC-04.3** Given đã chọn tên, When chạm thêm "Homestay Biển Xanh", Then lưu ngay (1 chạm), ô đó nền
  `primary-soft` + ô tích; chạm lại thì bỏ phiếu. Đã chọn ít nhất một ô và lưu xong thì
  cuối màn có "✓ Đã lưu lựa chọn của bạn."
- **AC-04.4** Given lựa chọn có nhiều phiếu nhất, Then có nhãn "★ Nhiều người chọn nhất" ở dòng riêng, không tô nền;
  hai lựa chọn hòa thì cả hai có nhãn.
- **AC-04.5** Given máy B mất mạng, When chạm vote, Then ô quay lại trạng thái cũ và báo lỗi.
- **AC-04.6 [Q5]** Given "Tuấn" đã được máy C chọn, When máy B chạm "Tuấn", Then hỏi "Tên Tuấn đang được
  dùng trên một máy khác. Đây là bạn trên máy mới?"; đồng ý → máy B là Tuấn và hoạt động kèo có dòng
  "Tuấn vừa mở kèo trên một máy khác".
- **AC-04.7** When gõ tên mới "tuan", "Tuấn.", "TUAN 😀" hay "T u a n" khi đã có "Tuấn", Then app hỏi "Bạn là Tuấn này à?"
  thay vì tạo tên mới. Tên chỉ có emoji hay dấu câu → "Tên cần có chữ hoặc số".
- **AC-04.9** Given Nam vào kèo lúc 20:00, Then trong 48 giờ avatar Nam có nhãn "mới" ở mọi chỗ (S3, S4, S7, S8, S10,
  S11); sau 48 giờ nhãn mất. Người tạo kèo không bao giờ có nhãn.
- **AC-04.8** Given kèo đã đủ 20 người [Q10], When gõ tên mới, Then báo "Kèo đã đủ 20 người."
- **AC-04.10** Given kèo đã chốt và máy đã chọn tên Khoa, Then S6 có dòng "Bạn là Khoa · Không phải bạn?"; bấm "Không phải bạn?"
  thì máy trở lại chưa chọn tên. [v1.5.1] "Bạn là ai trong nhóm?" mở luôn (S3 và S6); đóng lại thì vẫn là chưa chọn tên.
- **AC-04.11** Given máy chưa chọn tên (hoặc vừa bấm "Không phải bạn?"), Then đầu S3 và S6 (kể cả khi chưa có khoản chi) có "Bạn chưa
  chọn tên · Chọn tên của bạn"; When chọn lại tên cũ, Then phiếu cũ hiện đúng như trước, không thêm hay bỏ phiếu, và
  người tạo thấy lại "Chốt kèo"/"Sửa kèo" (S3), "Chọn lại ngày đi" (S6) mà không tải lại trang. Ở S6 đã có khoản chi, cả thẻ
  "Bạn là ai trong nhóm?" chạm được.
- **AC-04.12** Given đã chọn tên, When chạm một lựa chọn nhiều lần liên tiếp, Then ô và số phiếu đổi ngay từng lần, chỉ gửi
  trạng thái cuối một lần sau 250 ms, hiện "Đang lưu…" cạnh dòng tên và không có toast (toast chỉ khi lỗi hoặc AC-04.2);
  sang trang khác trong app, ẩn app hay khóa máy khi chưa hết 250 ms vẫn lưu. Đang lưu thì chưa bấm được "Không phải bạn?".
  Mất mạng giữa nhiều lần chạm thì ô quay về đúng trạng thái trên server.
- **AC-04.13 [v1.5.1]** Given lựa chọn vừa bị bỏ ở "Sửa kèo", When chạm nó ở máy khác, Then báo "Lựa chọn này vừa được đổi. Đã tải lại bảng mới."

### US-05 Ai chưa vote
- **AC-05.1** Given 6/7 đã vote, Then người tạo thấy "Bạn rủ · 6/7 đã chọn · còn Khoa".
- **AC-05.2** When bấm "Nhắc người chưa chọn", Then copy tin "Còn Khoa chưa chọn ngày cho kèo Vũng Tàu 2N1Đ nè!
  Chạm link chọn ngày bạn đi được, 1 phút thôi: {link}" và báo đã copy.

### US-06 Chốt kèo
- **AC-06.1** Given tôi là người tạo, When bấm "Chốt kèo", Then S5 chọn sẵn "T7–CN 21–22/11" và "Homestay
  Biển Xanh" (★ Nhiều người chọn nhất), có câu "Còn Khoa chưa chọn. Chốt luôn cũng được, Khoa vẫn xem được kết quả."
- **AC-06.2** When bấm "Chốt kèo" ở S5, Then mọi máy thấy thẻ ghim "Đã chốt · T7–CN 21–22/11 · Homestay
  Biển Xanh · 7 người đi" ở đầu tab Kèo và không vote được nữa.
- **AC-06.3** Given tôi không phải người tạo, Then không thấy nút "Chốt kèo"; gọi thẳng action → `FORBIDDEN`.
- **AC-06.4** Given chỗ đã chốt có link, Then thẻ ghim S6 vẫn có "Xem chỗ ở ({tên miền})".
- **AC-06.6 [R2, v1.4]** Given kèo chưa chốt và chưa có gì, Then không có thanh tab; mở thẳng link Lịch trình, Chi tiêu, Thêm khoản chi,
  Trả tiền thấy "Kèo chưa chốt" và nút "Về trang chọn ngày"; gọi thẳng `createExpense` → `NOT_CLOSED`, DB không đổi. Chốt xong thì
  hiện đủ 4 tab. Chốt rồi mở lại mà đã có khoản chi hay mục lịch trình thì vẫn còn đủ 4 tab, khoản chi vẫn ghi tiếp được.
- **AC-06.5** Thẻ ghim có "Còn 21 ngày" / "Ngày mai đi" / "Ngày 2/3"; đi xong thì không còn.

### US-07 Mở lại vote [Q7]
- **AC-07.1** Given kèo đã chốt, When người tạo bấm "Chọn lại ngày đi" và xác nhận "Mở lại", Then thẻ ghim mất, phiếu cũ
  còn nguyên, mọi người vote tiếp được; chi tiêu không đổi.
- **AC-07.2** Given vừa chốt kèo, When bấm Back của trình duyệt, Then không về màn chốt; mở lại vote rồi vẫn chốt được lần nữa.

### US-08 Sửa kèo
- **AC-08.1** Given kèo chưa chốt, When người tạo bỏ lựa chọn "28–29/11", Then lựa chọn và phiếu của nó mất;
  các lựa chọn khác giữ nguyên phiếu.

## B. Chi tiêu

### US-09 Thêm khoản chi
- **AC-09.1** Given Tuấn đã chọn tên, When ở S7 nhập 600.000, "Bia", Ai đã trả = Tuấn, bỏ chọn Mai và Thảo,
  Then thấy "Chia đều 5 người, mỗi người 120.000 ₫" và "Mai và Thảo không bị tính khoản này.";
  không có câu làm tròn.
- **AC-09.2 [Q1]** When chọn cả 7 người cho 600.000, Then thấy "Chia lẻ nên làm tròn đến 1.000 ₫: 86.000 ₫
  mỗi người, riêng Tuấn (người trả) 84.000 ₫."
- **AC-09.3** When bấm "Lưu khoản chi", Then về S8, toast "Đã lưu khoản Bia. App đã tính lại phần mỗi người."
- **AC-09.4** Given số tiền < 1.000 ₫, > 500.000.000 ₫, có số lẻ, hoặc không chọn ai để chia, Then không lưu được, báo lỗi tại ô.
- **AC-09.9** When gõ 1–3 chữ số ở "Số tiền", "Số riêng" hay giá mỗi đêm (vd 15), Then hiện chip 15.000 ₫ · 150.000 ₫ ·
  1.500.000 ₫ (chỉ mức không quá trần; trần của số riêng là số tiền của khoản), chạm là điền.
- **AC-09.5** "Ai đã trả?" là hàng chip chọn một người. Mặc định: "Ai đã trả" = tôi, "Chia cho ai" = cả nhóm.
- **AC-09.6 [R3a, v1.1]** Given Hùng ghi bia 400.000 ₫ chia Hùng, Tuấn, Mai, When chọn "Chia không đều" và
  nhập Tuấn 200.000, Then thấy "Tuấn trả 200.000 ₫." và "2 người còn lại, mỗi người 100.000 ₫";
  lưu xong số dư Tuấn −200.000 ₫. Màn mặc định không có ô số riêng.
- **AC-09.7 [R3a]** Given số riêng vượt số tiền, hết tiền cho người còn lại, hoặc ai cũng có số riêng mà tổng lệch,
  Then không lưu được, báo câu R3a ở ô "Chia cho ai?". [v1.5.1] Số riêng của Lan là 0 → "Phần của Lan: phải lớn hơn 0 (không tính người
  này thì chạm bỏ tên ở mục Chia cho ai?)".
- **AC-09.8 [R3a]** Given khoản có số riêng, When mở sửa, Then ô số riêng hiện sẵn; bỏ số riêng rồi lưu → lịch sử có
  "Phần riêng của Tuấn: 200.000 ₫ → không có".
- **AC-09.10 [R16, v1.2]** S7 có 4 chip "Phân loại (không bắt buộc)"; chọn được một, chạm lại là bỏ chọn; không chọn vẫn lưu
  được. Khoản có phân loại thì S8 hiện nhãn cạnh tên khoản.
- **AC-09.11** Ô "Số tiền" và "Số riêng" nhận "150k", "1tr5", "1,5tr", "2,8 triệu", "500 nghìn", "300 ngàn", "2 củ" (dán, đọc giọng nói hoặc bàn phím đầy đủ; "5 triệu 50" hay "2 triệu 800 nghìn" thì không đoán) và đổi thành số đầy đủ khi rời ô; không đọc được thì báo "Nhập số nguyên
  đồng, ví dụ 150.000".
- **AC-09.12** When bấm "Lưu khoản chi" nhiều lần liền, Then chỉ có một khoản.
- **AC-09.13 [v1.5]** Ở "Chia cho ai?", đang chọn đủ cả nhóm thì nút ghi "Bỏ chọn hết"; chưa đủ thì ghi "Chọn cả nhóm".

### US-10 Bảng chi tiêu
- **AC-10.1** Given 3 khoản dữ liệu mẫu, Then S8 hiện "Chi tiêu · 3 khoản · 5.850.000 ₫", từng khoản
  ("Bia 600.000 ₫ · Tuấn trả · chia 5, trừ Mai và Thảo · 120.000 ₫/người") và "Ai trả thêm, ai nhận lại": Hùng được nhận lại 1.930.000 ₫,
  Linh được nhận lại 1.580.000 ₫, Tuấn cần trả 270.000 ₫, Mai cần trả 750.000 ₫, Thảo cần trả 750.000 ₫, Nam cần trả 870.000 ₫,
  Khoa cần trả 870.000 ₫.
- **AC-10.5 [R4, v1.4]** Given An đã chuyển Dũng 100.000 ₫ rồi khoản đó sửa thành Chi trả, Then S8 ghi An vừa "cần trả 100.000 ₫" vừa
  "được nhận lại 100.000 ₫", không ghi "đã xong".
- **AC-10.2** Given khoản chia lẻ, Then dòng khoản ghi rõ phần khác ("86.000 ₫/người, Tuấn 84.000 ₫").
- **AC-10.6 [v1.5]** Given khoản chia không đều hoặc có người không tính, chưa sửa lần nào, When người không có quyền sửa xem S8, Then có
  "Xem chi tiết" mở trang chỉ đọc, ghi phần của từng người.
- **AC-10.3** Given chưa có khoản nào, Then "Chưa có khoản chi nào" + nút "Thêm khoản chi".
- **AC-10.4** "Hoạt động" gom theo ngày ("Hôm nay", "Hôm qua", "T7 21/11"), hiện 5 dòng mới nhất; bấm "Xem n hoạt động trước đó" để
  mở phần còn lại (tối đa 100 dòng). Sửa số tiền thì ghi rõ "600.000 ₫ → 700.000 ₫".

### US-11 Sửa / xóa khoản chi
- **AC-11.1 [Q3]** Given Bia do Tuấn ghi và trả, Then Tuấn và Hùng (người tạo) thấy nút sửa; Mai không thấy.
- **AC-11.2** Given Bia đang chia 6 (có Mai), When Tuấn sửa thành chia 5 (bỏ Mai) lúc 21:12, Then số dư mọi
  người tính lại; Mai mở tab Chi tiêu thấy banner "Tuấn vừa sửa khoản Bia (21:12): chia 6 người → chia 5 người.
  Bạn không còn bị tính tiền bia.", "Trước thay đổi này 850.000 ₫ / Bây giờ bạn trả 750.000 ₫", và
  "Thay đổi với người khác: Hùng, Linh, Tuấn, Nam, Khoa: mỗi người trả thêm 20.000 ₫. Thảo không thay đổi."
- **AC-11.3** When Mai bấm "Đã hiểu", Then banner mất trên mọi máy của Mai và chấm đỏ tab Chi tiêu tắt.
- **AC-11.4** Given khoản Bia đã sửa, Then dòng khoản có nhãn "Đã sửa" và "Lịch sử" hiện từng lần sửa
  (ai, giờ, trước → sau).
- **AC-11.9 [R16]** When đổi phân loại khoản Bia, Then "Lịch sử" có dòng "Phân loại: Ăn uống → Đi lại".
- **AC-11.5** Given máy A và B cùng mở form sửa Bia, When A lưu trước rồi B lưu, Then B nhận "Số liệu vừa thay
  đổi. Mình đã tải số mới." và form của B hiện số của A.
- **AC-11.7** Given Khoa đã bấm "Đã hiểu", When Linh thêm khoản "Cà phê" 140.000 ₫ chia 7 lúc 20:05, Then Khoa mở tab Chi
  tiêu thấy banner "Linh vừa thêm khoản Cà phê 140.000 ₫ (20:05): phần của bạn 20.000 ₫." và tab Chi tiêu có chấm đỏ
  khi Khoa ở tab khác; Linh (người ghi) không thấy banner này; người không bị tính không thấy.
- **AC-11.8** Given banner chỉ có khoản mới thêm, Then không có khối "Thay đổi với người khác"; có cả khoản sửa thì khối
  này chỉ tính phần của khoản sửa/xóa. Khoản mới thêm rồi bị sửa/xóa trước khi tôi bấm "Đã hiểu" cũng không tính.
- **AC-11.11 [v1.5.1]** Given Hùng đang mở form sửa khoản mà Khoa vừa xóa, When Hùng lưu hoặc xóa, Then về danh sách với câu "Khoản chi này
  vừa được xóa."; mở link khoản đã xóa cũng về danh sách. Không bao giờ hiện "Không tìm thấy kèo này".
- **AC-11.10** Given trước đó tôi không nợ ai, Then khối "Thay đổi với bạn" chỉ ghi "Bạn cần trả 150.000 ₫", không có ô "0 ₫".
- **AC-11.6** When xóa một khoản (xác nhận), Then khoản biến mất khỏi danh sách và số dư, vẫn còn trong
  hoạt động "Hùng đã xóa khoản …".

## C. Trả tiền

### US-12 Tài khoản nhận tiền
- **AC-12.8** S9 có 8 chip ngân hàng phổ biến (Vietcombank, MB Bank, Techcombank, ACB, BIDV, VietinBank, VPBank, TPBank) và ô
  "Tìm ngân hàng": gõ không dấu tên ngắn, tên đầy đủ hoặc mã quen ("vcb", "tcb", "mb", "agri"), Enter chỉ chọn khi đúng mã/tên hoặc còn một kết quả,
  còn lại phải chạm chip. Cạnh mã QR xem trước ghi rõ ngân hàng đang chọn.
  Ngân hàng đang chọn luôn hiện.
- **AC-12.1** Given Hùng được nhận 1.930.000 ₫, When mở S9, chọn MB Bank, nhập "0000 1111 2222",
  tên "Nguyễn Văn Hùng", Then ô tên hiện "NGUYEN VAN HUNG" và có QR xem trước; lưu xong S11 hiện
  "Nhận tiền vào: MB Bank ···2222 · Sửa".
- **AC-12.2 [Q4]** Then S9 có câu "Chỉ người trong nhóm đã chọn tên mới thấy số tài khoản này. Bạn xóa được
  bất cứ lúc nào."
- **AC-12.3** Given máy chưa chọn tên, Then không có số TK nào trong HTML/JSON trả về (kiểm bằng xem nguồn).
- **AC-12.4** When Hùng bấm "Xóa tài khoản", Then người nợ Hùng thấy "Hùng chưa nhập tài khoản nên chưa có mã để
  quét…" và nút "Nhắc Hùng nhập tài khoản" thay cho QR.
- **AC-12.9** Given người nhận chưa nhập tài khoản, Then nút chính của thẻ S10 là "Nhắc Hùng nhập tài khoản" (copy tin nhắc), "Mình đã chuyển…" là nút phụ; tin có số tiền và link mở thẳng màn nhập.
- **AC-12.7** Given máy gắn vào tên có sẵn chưa đủ 24 giờ, Then S9 không cho lưu/xóa (xem AC-23.1).
- **AC-12.5** Given Hùng mở kèo khác trên cùng máy, When vào S9, Then ngân hàng/số TK/tên được điền sẵn
  (nhớ trên máy), vẫn phải bấm "Lưu tài khoản". [v1.5] Có dòng "Đang điền sẵn tài khoản đã lưu trên máy này (NGUYEN VAN HUNG)" và nút
  "Xóa trắng" (chỉ xóa chữ trong ô); lưu xong thì dòng này mất.
- **AC-12.10 [v1.5]** Given Hùng vừa xem S9, When cùng máy đổi sang tên Mai rồi mở lại S9 (kể cả bấm Back), Then form dựng lại cho Mai: có dòng
  báo như trên, không giữ âm thầm tài khoản của Hùng. Xóa tài khoản xong mở lại thì ô trống. Máy đang chờ 24 giờ thì không điền sẵn.
- **AC-12.6 [Q9]** Given Hùng được nợ mà chưa nhập TK, When ở tab Kèo hoặc Chi tiêu, Then tab Trả tiền có chấm đỏ.

### US-13 Thấy mình nợ ai và QR
- **AC-13.1** Given Khoa đã chọn tên, Hùng đã nhập TK, When mở tab Trả tiền, Then thấy "Trả tiền cho Hùng ·
  Vũng Tàu 2N1Đ · lần 1/1", "870.000 ₫", nhãn "Chưa chuyển", mã QR, nút "Lưu ảnh QR", 3 bước, ghi chú
  "Có máy thứ hai thì quét thẳng mã này", bảng Ngân hàng MB Bank / Chủ TK NGUYEN VAN HUNG / Số TK
  0000 1111 2222 / Số tiền 870.000 ₫ / Nội dung GOPKEO VT2 KHOA.
- **AC-13.2** When bấm copy cạnh Số tiền, Then clipboard là "870000" (số trơn); copy Số TK là "000011112222";
  copy Nội dung là "GOPKEO VT2 KHOA".
- **AC-13.3** When bấm "Lưu ảnh QR", Then tải về một ảnh PNG có mã QR, số tiền và tên người nhận; mã QR là
  một `<img>` chạm giữ để lưu được.
- **AC-13.4** Given quét QR bằng app ngân hàng (thủ công M-3), Then app điền đúng số TK, tên chủ TK,
  870.000 ₫ và nội dung.
- **AC-13.5** Given Tuấn phải chuyển 2 người (Hùng 190.000 ₫, Linh 80.000 ₫), Then thấy 2 thẻ "lần 1/2",
  "lần 2/2"; thẻ 1 mở, thẻ 2 thu gọn; đánh dấu xong thẻ 1 thì thẻ 2 tự mở.
- **AC-13.6** Given Khoa không nợ ai, Then "Bạn không cần chuyển cho ai nữa."
- **AC-13.7** Given người mới mở link sau khi có chi tiêu (US-20), Then tab Kèo có nút "Xem mình cần trả bao nhiêu";
  chạm tên ở S4 → tới thẳng S10 của mình (≤ 2 chạm).

### US-14 Đánh dấu đã chuyển, hoàn tác
- **AC-14.1** When Khoa bấm "Mình đã chuyển 870.000 ₫ cho Hùng", Then P14: "Đã chuyển · 21:40", "Đã ghi nhận
  bạn chuyển cho Hùng. Hùng sẽ thấy tên bạn trong mục "Đã trả".", "Bạn không cần chuyển cho ai nữa.",
  nút "Hoàn tác" và "Xong".
- **AC-14.2** When Khoa bấm "Hoàn tác", Then quay về trạng thái "Chưa chuyển", Hùng thấy Khoa lại ở "Chưa trả bạn".
- **AC-14.3** Given Tuấn vừa sửa khoản làm số Khoa nợ đổi, When Khoa bấm nút với số cũ, Then báo "Số liệu vừa
  thay đổi" và hiện số mới, chưa ghi gì.
- **AC-14.5 [v1.4]** Dưới nút "Mình đã chuyển…" luôn có câu "Bấm khi bạn đã trả tiền mặt hoặc đã chuyển khoản. App không tự chuyển tiền."
- **AC-14.6 [v1.5.1]** Given Khoa đã chuyển Hùng 270.000 ₫ rồi có khoản mới làm Khoa thiếu thêm 50.000 ₫, Then thẻ S10 ghi 50.000 ₫ kèm "Đã
  chuyển 270.000 ₫ trước đó · còn thiếu", nhãn "Chưa chuyển đủ" thay cho "Chưa chuyển".
- **AC-14.4** Given Nam (không phải người ghi), Then không hoàn tác được lần chuyển của Khoa.

### US-15 Người được nợ xem ai đã trả
- **AC-15.1** Given Nam đã trả 870.000 ₫, Khoa và Tuấn chưa, Then Hùng thấy "Tổng bạn được nhận lại 1.930.000 ₫" (một
  dòng, không ngắt), "Bạn đã nhận 870.000 ₫ · Còn 1.060.000 ₫ từ 2 người", "Chưa trả bạn (2)": Khoa 870.000 ₫,
  Tuấn 190.000 ₫, "Đã trả bạn (1)": Nam 870.000 ₫ Đã chuyển, và câu "'Đã chuyển' do người trả tự đánh dấu.
  Bạn nên kiểm tra lại trong app ngân hàng." Không dòng nào có lần chuyển gần nhất do người trả tự đánh dấu
  thì không có câu này.
- **AC-15.2** Given mọi người đã trả đủ, Then "Mọi người đã trả đủ cho bạn."

### US-16 Tin nhắc
- **AC-16.1** When Hùng bấm "Nhắc 2 người chưa trả", Then P20 (Gửi cả nhóm, Nhẹ nhàng) có tin "Nhắc nhẹ kèo
  Vũng Tàu 2N1Đ: Khoa còn 870.000 ₫, Tuấn còn 190.000 ₫, chuyển cho Hùng giúp mình nhé. Mở link để quét mã
  QR, số tiền đã điền sẵn: {link}".
- **AC-16.2** When bỏ chọn Tuấn ở "Nhắc ai", Then tin chỉ còn Khoa.
- **AC-16.3** When chọn "Ngắn gọn", Then tin đổi theo mẫu ngắn gọn R11; không có "nè"/"nha".
- **AC-16.4** When sửa chữ rồi bấm "Copy tin nhắc", Then clipboard đúng chữ đã sửa, tới P16 "Đã copy. Mở Zalo
  và dán vào nhóm."
- **AC-16.5** When chọn "Nhắn riêng từng người", Then P21: mỗi người 1 tin chỉ có phần của họ, nút "Copy tin
  cho Khoa"; copy xong nút đổi "Đã copy tin cho Khoa · dán vào Zalo".
- **AC-16.6** Given Hùng chưa nhập TK, When bấm nhắc, Then được mời nhập tài khoản trước, có nút quay lại tab Trả tiền.
- **AC-16.7** Link trong tin mở thẳng tab Trả tiền của kèo.
- **AC-16.8** Given đã copy tin nhắc, When bấm "Xong" (hoặc rời trang) rồi mở lại, Then thấy "Xem trước tin nhắc", không
  còn màn "Tin nhắc đã copy". Tiêu đề trang: "Nhắc trả tiền · Góp Kèo".

### US-17 Tiến độ cả nhóm
- **AC-17.1** Given Nam trả Hùng 870.000 ₫ và Mai trả Linh 750.000 ₫, Then S6/S11 hiện "Cả nhóm đã trả" "Xong 2/6 lần
  chuyển" (chưa ai trả đồng nào: "Chưa ai trả") và "1.620.000 / 3.510.000 ₫", thanh tiến độ ~46%.

### US-18 Hoàn lại sau khi sửa [Q6]
- **AC-18.1** Given Bia chia 6 (có Mai), kế hoạch cho Mai → Hùng 850.000 ₫ và Mai đã đánh dấu chuyển, When Bia
  đổi thành chia 5, Then Mai thấy "Bạn đã chuyển cho Hùng 850.000 ₫ · Bạn được hoàn lại 100.000 ₫ · Hùng sẽ
  chuyển lại cho bạn khoản này."; Hùng thấy ở tab Trả tiền thẻ "Hoàn lại cho Mai 100.000 ₫" (có QR nếu Mai đã
  nhập TK, nếu chưa thì "Mai chưa nhập tài khoản"). Khớp prototype P11 đã sửa.
- **AC-18.2** Given Mai chưa nhập TK và được hoàn, Then tab Trả tiền của Mai có thẻ mời nhập tài khoản và chấm đỏ.
- **AC-18.3** When Hùng bấm "Mình đã hoàn 100.000 ₫ cho Mai", Then dòng hoàn lại xong, tiến độ tính cả dòng này.
- **AC-18.4 [v1.5.1]** Given Khoa đã chuyển 300.000 ₫ cho Hùng rồi mọi khoản chi bị xóa, Then S6 của Hùng ghi "Bạn cần hoàn lại 300.000 ₫" và nút
  "Hoàn lại 300.000 ₫ cho Khoa", S6 của Khoa ghi "Bạn được nhận lại 300.000 ₫ · chờ Hùng hoàn lại", S8 hai máy có dòng "Bạn … cần trả /
  được nhận lại". Hùng hoàn xong thì chỉ có một dòng đã xong, không có dòng hoàn ngược lại.

### US-19 Đánh dấu đã nhận [Q13]
- **AC-19.1** Given Khoa chưa trả, When Hùng bấm "Đã nhận" ở dòng Khoa và xác nhận, Then Khoa chuyển sang
  "Đã trả bạn" với ghi chú "Hùng đánh dấu đã nhận"; Khoa thấy dòng của mình đã xong; Hùng hoàn tác được.

### US-20 Người mới xem nợ
- Xem AC-13.7.

### US-21 "Chưa nhận được"
- **AC-21.1** Given Khoa đã bấm "Mình đã chuyển 870.000 ₫ cho Hùng", When Hùng ở S11 bấm "Chưa nhận được" ở dòng
  Khoa và xác nhận "Bạn chưa thấy 870.000 ₫ từ Khoa trong tài khoản?", Then Khoa quay lại "Chưa trả bạn (…)" ở S11
  của Hùng, tiến độ cả nhóm giảm 1 lần chuyển, và hoạt động có dòng "Hùng báo chưa nhận được 870.000 ₫ từ Khoa".
- **AC-21.2** Then thẻ S10 của Khoa quay lại "Chưa chuyển" và hiện "Hùng báo chưa nhận được khoản bạn đánh dấu lúc
  21:40. Kiểm tra lại trong app ngân hàng rồi hỏi Hùng trong Zalo."; Khoa đánh dấu lại được.
- **AC-21.3** Given lần "Đã nhận" do chính Hùng đánh dấu, Then không có nút "Chưa nhận được" (chỉ "Hoàn tác").
- **AC-21.5 [v1.5.1]** Given Khoa đã chuyển 270.000 ₫, còn thiếu 50.000 ₫, Then ở "Chưa trả bạn" nút ghi rõ lần chuyển trước: "Chưa nhận được
  270.000 ₫ lần trước"; lần do Hùng tự ghi thì "Hùng đánh dấu đã nhận 270.000 ₫ lần trước" cạnh "Hoàn tác".
- **AC-21.4** Given Nam (không phải người nhận), Then không thấy nút; gọi thẳng action → `FORBIDDEN`, DB không đổi.

### US-22 Giải thích gộp nợ
- **AC-22.1** Given Khoa nợ Hùng 870.000 ₫, Then ngay dưới thẻ đầu ở S10 có dòng "Nhiều người đã trả tiền chung. App tính
  gộp để bạn chuyển ít lần nhất. Xem chi tiết" (chỉ một người ứng tiền: "Đây là phần của bạn ở tất cả các khoản, cộng lại.").
- **AC-22.2** When bấm "Xem chi tiết", Then sheet hiện: "Homestay 2.800.000 ₫ · Hùng trả · phần bạn 400.000 ₫",
  "Hải sản tối 2.450.000 ₫ · Linh trả · phần bạn 350.000 ₫", "Bia 600.000 ₫ · Tuấn trả · phần bạn 120.000 ₫",
  "Tổng phần của bạn 870.000 ₫ − bạn đã trả 0 ₫ = bạn cần chuyển 870.000 ₫", "Chuyển cho Hùng 870.000 ₫", và câu
  "Thay vì chuyển riêng cho từng người đã trả, app gom lại để mỗi người chuyển ít lần nhất. Tổng tiền không đổi."
- **AC-22.3** Given Mai, Then dòng Bia ghi "không tính bạn"; Given Tuấn, Then thấy "Bạn đã trả: Bia 600.000 ₫",
  "Tổng phần của bạn 870.000 ₫ − bạn đã trả 600.000 ₫ = bạn cần chuyển 270.000 ₫", "Chuyển cho Hùng 190.000 ₫",
  "Chuyển cho Linh 80.000 ₫".
- **AC-22.4 [v1.5.1]** Given như AC-14.6, Then "Xem chi tiết" ghi "Chuyển cho Hùng 320.000 ₫ − đã chuyển 270.000 ₫ = còn 50.000 ₫", và câu dưới thẻ
  nói rõ đã trừ phần đã chuyển, kể cả khi nhiều người đã trả tiền chung.
- **AC-22.5 [v1.5.1]** Given thẻ đầu là "Hoàn lại cho Mai", Then "Xem chi tiết" ghi "Mai đã chuyển bạn 850.000 ₫ − phần Mai phải trả bạn 750.000 ₫
  = bạn hoàn lại Mai 100.000 ₫"; đã xóa hết khoản chi thì nói rõ không ai phải trả phần nào nữa.

### US-23 Chống chiếm tài khoản nhận tiền
- **AC-23.1** Given máy B chọn tên "Hùng" (đã có máy A) và xác nhận "Đây là bạn trên máy mới?", When máy B mở S9,
  Then thấy "Máy mới cần đợi 24 giờ mới được đổi tài khoản nhận tiền. Bạn dùng máy cũ, hoặc quay lại sau 21:05 24/11."
  (giờ = lúc gắn + 24 giờ), không lưu hay xóa được; gọi thẳng action → `FORBIDDEN`, tài khoản không đổi.
- **AC-23.2** Given máy A của Hùng bấm "Không phải bạn?" (bỏ gắn tên) rồi máy B chọn "Hùng", Then máy B vẫn phải đợi 24 giờ.
- **AC-23.3** Given máy A là máy tạo kèo (tên Hùng do máy A tạo), Then máy A lưu/xóa tài khoản ngay được.
- **AC-23.4** Given Hùng đã có tài khoản và lưu một số TK khác lúc 21:05 23/11, When Khoa mở S10 trong 48 giờ sau
  đó, Then thẻ "Trả tiền cho Hùng" có cảnh báo màu đỏ phía trên QR "Hùng vừa đổi tài khoản nhận tiền lúc 21:05
  23/11, hãy hỏi lại Hùng trong Zalo trước khi chuyển."; sau 48 giờ cảnh báo mất. Lần nhập đầu không có cảnh báo.
- **AC-23.6** Given Nam chưa nhập tài khoản, máy X chọn tên "Nam" và sau 24 giờ nhập tài khoản lần đầu lúc 09:30 25/11,
  When người nợ Nam mở S10 trong 48 giờ sau đó, Then thẻ có cảnh báo "Tài khoản nhận tiền của Nam vừa được nhập từ
  một máy mới lúc 09:30 25/11, hãy hỏi lại Nam trong Zalo trước khi chuyển."; sau 48 giờ cảnh báo mất.
- **AC-23.5** Then hoạt động của kèo (cả người chưa chọn tên) có "Hùng vừa lưu tài khoản nhận tiền (MB Bank)"
  hoặc "Hùng vừa xóa tài khoản nhận tiền", không có số TK.
- **AC-23.7** Given Hùng đã nhập tài khoản và máy này không phải máy gốc của tên Hùng, When bấm "Không phải bạn?", Then app hỏi "Chọn tên khác?" và báo chọn lại tên Hùng
  phải đợi 24 giờ mới đổi được tài khoản; "Thôi" thì giữ tên. Người chưa nhập tài khoản: đổi luôn, không hỏi.
- **AC-23.8** Given Hùng là tên đầu tiên máy A tạo trong kèo, When bấm "Không phải bạn?" (không bị hỏi), chọn tên khác, "Không phải bạn?" rồi chọn lại Hùng, Then
  lưu/xóa tài khoản ngay được, không có dòng "vừa mở kèo trên một máy khác". Máy B chọn Hùng sau khi A bỏ vẫn theo AC-23.2.
- **AC-23.9** Given máy A đã tạo tên "Khao" rồi gõ tên thứ hai "Khoa" trong cùng kèo, Then nhập tài khoản cho Khoa được
  ngay; When bấm "Không phải bạn?" (đã nhập tài khoản thì được báo trước như AC-23.7) rồi chọn lại Khoa, Then phải đợi 24 giờ.

### US-26 Tạo kèo mới với nhóm này [R13, v1.1]
- **AC-26.1** Given kèo đã chốt và máy đã chọn tên, Then S6 có link "Tạo kèo mới với nhóm này"; kèo đang vote hoặc máy
  chưa chọn tên thì không có.
- **AC-26.2** When Hùng chạm link, Then mở S1 với "Tên của bạn" = Hùng và "Rủ lại nhóm cũ" có chip của từng người, chọn sẵn tất cả.
- **AC-26.3 [v1.5]** Given Hùng bỏ chọn Linh rồi tạo kèo, Then kèo mới có Hùng và Tuấn, không có Linh; thêm khoản chi chia được ngay cho Tuấn. Tuấn mở link,
  chạm tên mình là vào, không phải gõ; máy của Tuấn đợi 24 giờ mới nhập được tài khoản. Không số tài khoản nào được chép sang.
- **AC-26.5** Given máy đã chọn tên ở kèo khác mở một kèo chưa có tên mình, Then ô "Tên của bạn" điền sẵn tên đó, sửa được; chưa ghi gì cho tới khi bấm "Vào kèo".
- **AC-26.4** Given máy không thuộc kèo cũ, When mở `/tao?tu=<slug>`, Then form như thường, không có tên nhóm cũ.

### US-27 Ảnh tổng kết kèo [R14, v1.1]
- **AC-27.1** Given kèo có ít nhất một khoản chi, Then S8 có nút "Ảnh tổng kết"; chạm → sheet có ảnh và nút "Lưu ảnh".
- **AC-27.2** Ảnh có tên kèo, ngày/chỗ đã chốt (nếu có), tổng chi, từng người đã chi và nhận/trả, tiến độ, giờ lập.
- **AC-27.3** Ảnh không có số tài khoản, tên chủ tài khoản, link hay slug của kèo.
- **AC-27.4** Ảnh là PNG dọc (cao > rộng) ở 360 và 390 px, trang không tràn ngang, axe không lỗi nghiêm trọng.
- **AC-27.5** "Chốt sổ" có "Trung bình ~x ₫/người"; khi có khoản được phân loại thì có thanh tỷ lệ và "Ăn uống 50%", khoản chưa
  phân loại là "Khác"; chưa phân loại khoản nào thì không có thanh.
- **AC-27.6** When chạm "Kỷ niệm", Then ảnh vẽ lại có "TỔNG KẾT CHUYẾN ĐI", tên kèo, ngày · chỗ, "11 người bạn", tổng chi, trung
  bình, biểu đồ phân loại (hoặc "n khoản chi"), "Lập bằng Góp Kèo".
- **AC-27.7** Ảnh "Kỷ niệm" không có tên thành viên nào, không có "Nhận/Trả/Đã chi/nợ", số tài khoản, link hay slug.
- **AC-27.8** When đổi chip liên tục, Then ảnh và tên tệp cuối cùng khớp chip đang chọn; "Lưu ảnh" và "Gửi ảnh" cùng một hàng.

### US-28 Thẻ xem trước link và "Gửi ảnh" [R15, v1.1]
- **AC-28.1** Given kèo đã có khoản chi và tài khoản, When máy lạ tải trang kèo, Then thẻ `og:` và ảnh chỉ có tên kèo,
  người rủ, trạng thái; không có số tiền, số TK, tên khoản chi, tên chỗ. Slug không tồn tại → ảnh 404.
- **AC-28.2** Given máy chia sẻ được tệp, Then có nút "Gửi ảnh" gửi đúng PNG; đóng bảng chia sẻ thì không có câu lỗi và không
  tự tải ảnh. Máy không hỗ trợ thì không có nút, "Lưu ảnh" như cũ.
- **AC-28.3** Trên iPhone/iPad không có nút tải ảnh (Zalo báo "Không tìm thấy ứng dụng"), chỉ có "Lưu / Gửi ảnh" mở bảng chia sẻ, hướng dẫn
  ghi "chọn Lưu hình ảnh". Không mở được thì nút đổi thành "Chưa mở được, bấm lại". Máy không chia sẻ được: chạm giữ hoặc chụp màn hình.

### US-29 Ghim ghi chú và album ảnh [R17, v1.2]
- **AC-29.1** Given kèo đã chốt và tôi đã chọn tên, Then thẻ ghim S6 có nút "+ Ghi chú / Link ảnh"; đã có nội dung thì nút là
  "Sửa ghi chú / ảnh". Chưa chọn tên thì chỉ xem, không có nút.
- **AC-29.2** When lưu ghi chú nhiều dòng và link, Then ghi chú giữ xuống dòng, chuỗi dài không làm tràn ngang ở 360px; nút
  "Album ảnh cả nhóm (photos.app.goo.gl)" mở tab mới (`noopener noreferrer nofollow`).
- **AC-29.3** Given link không bắt đầu bằng `https://`, Then báo "Link ảnh cần bắt đầu bằng https://" và không lưu.
- **AC-29.4** When để trống rồi lưu, Then phần đó mất khỏi thẻ. Mỗi lần đổi có dòng hoạt động, không chép nội dung.
- **AC-29.5** Given Linh lưu ghi chú rồi Hùng chỉ đổi link album, Then trên ghi chú vẫn ghi "Linh ghim".

### US-30 Lịch trình [R18, v1.3]
- **AC-30.1** Đã chốt: tab Lịch trình có "Chuẩn bị" và "Ngày 1 · T5 14/1"… Mở lại để chọn ngày: vẫn còn lịch đã ghi, số ngày theo lựa chọn dài nhất.
- **AC-30.2** Thiếu tên hoặc link không `https://` → báo tại ô, không lưu. Thêm 18:30 rồi 05:00 thì 05:00 đứng trên.
- **AC-30.3** Mục "Chuẩn bị" không có ô giờ; giao cho Hùng thì hiện "Hùng lo"; tích xong thì mọi máy đều thấy.
- **AC-30.4** Given Linh vừa sửa mục Hùng đang mở, When Hùng lưu, Then báo "Người khác vừa sửa mục này…", chữ Hùng gõ còn nguyên;
  bấm lần nữa mới ghi đè.
- **AC-30.5** Bấm "Lưu" dồn dập chỉ thêm một mục.
- **AC-30.7** Mất mạng lúc lưu → báo "Mất kết nối…", chữ đang gõ còn nguyên; trang không tự tải lại khi đang mất mạng (mọi màn).
- **AC-30.8** Đang lưu thì chạm ra ngoài, Esc hay "Thôi" không đóng form.
- **AC-30.9 [v1.5.1]** Given mục đang mở vừa bị người khác xóa, When bấm "Lưu", Then form còn câu "Mục này vừa bị người khác xóa." và nút "Đóng".
- **AC-30.6** Xóa phải bấm hai lần; hoạt động ghi "Hùng xóa "Xe đón ở Quận 1" khỏi lịch trình". Chưa chọn tên thì chỉ xem.

### US-31 Sửa tên [R1, v1.3]
- **AC-31.1** Linhh sửa thành "Linh" → mọi nơi hiện tên mới, vẫn là người đó. Trùng tên người khác → "Trong kèo đã có người tên này…".
- **AC-31.2** Máy nhận lại tên từ máy khác không thấy "Sửa tên"; gọi thẳng action → `FORBIDDEN`.

### US-32 Kèo của bạn [R19, v1.3]
- **AC-32.1** Máy mới: trang chủ không có mục này. Máy đã vào kèo: có tên kèo, trạng thái, chạm là mở kèo.

### US-33 Phân vân nhiều nơi [R2, v1.4]
- **AC-33.1** Given chọn "Đang phân vân nhiều nơi", nhập Vũng Tàu 8–10/1 và Đà Lạt 9–10/1, When tạo kèo, Then S3 hỏi "Bạn muốn
  đi đâu nè?", Vũng Tàu rồi Đà Lạt đúng thứ tự nhập, mỗi nơi có ngày và chỗ ở của mình, số người chọn tính riêng. Đã gõ tên chuyến đi và chọn ngày trước
  khi đổi thì tên đó thành nơi đầu tiên, ngày vẫn còn. Lịch của nơi thứ hai mở ở tháng vừa xem.
- **AC-33.2** Nơi có tên mà chưa có ngày → "Chọn ngày cho Đà Lạt nhé"; có ngày hay chỗ ở mà chưa có tên → "Có nơi chưa ghi tên, bạn ghi giúp nhé"; nơi
  đó tự mở ra, chữ đã nhập còn nguyên. Nơi trống hoàn toàn thì bỏ qua. Ghi một nơi hai lần (không kể hoa thường) → báo gộp ngày vào một chỗ.
- **AC-33.3** Given Đà Lạt có 1 người chọn, When sửa tên thành "Đà Lạt mộng mơ", Then vẫn 1 người chọn, kể cả khi sửa nhiều lần trong cùng tab. Bỏ nơi đó → lượt chọn mất.
- **AC-33.5 [v1.5]** Đà Lạt có "KS Ngàn Sao", Vũng Tàu có "KS Bãi Sau": S5 chọn Đà Lạt thì chỉ thấy KS Ngàn Sao và "Chưa chọn chỗ ở"; gọi thẳng action chốt Đà Lạt với
  KS Bãi Sau → `VALIDATION`, DB không đổi. Đổi tên Đà Lạt ở "Sửa kèo" thì KS Ngàn Sao đi theo, lượt chọn còn nguyên.
- **AC-33.6 [v1.5]** Để trống "Tên chung của kèo" → tên kèo là "Vũng Tàu hay Đà Lạt".
- **AC-33.7 [v1.5.1]** Các nơi trước đã dùng đủ 10 chỗ ở → nơi chưa có chỗ ở ghi "Đã đủ tối đa 10 chỗ ở cho cả kèo", không có nút thêm.
- **AC-33.4** S5 chọn sẵn nơi nhiều người chọn nhất và chỗ ở nhiều người chọn nhất của nơi đó (chưa ai chọn chỗ ở thì "Chưa chọn chỗ ở"). Chốt xong: thẻ ghim, thẻ xem trước link, "Kèo của bạn", ảnh
  tổng kết có tên nơi đi; ở thẻ xem trước và ảnh "Kỷ niệm", số tiền gõ trong tên nơi bị che.

### US-34 Link lịch trình tham khảo [R18, v1.4]
- **AC-34.1** Dán "Xem video này nè! https://vt.tiktok.com/abc/ #vungtau" → lưu đúng link, hiện "Mở link (vt.tiktok.com)". Không có `https://` →
  báo tại ô. Xóa trắng rồi lưu → bỏ link. Chưa chọn tên thì mở được, không sửa được.

### US-35 Ghi nhiều việc một lúc [R18, v1.4]
- **AC-35.1** Ở form thêm một việc, bấm "Có nhiều việc? Ghi một lúc" → chữ đã gõ đi theo. Gõ "7h30 Ăn bánh khọt", "2h chiều tắm biển", "Chụp hình
  ở hải đăng" → xem trước 07:30, 14:00, "–"; nút ghi "Thêm 3 việc"; lưu xong ngày đó có đủ 3 mục.
  [v1.5] Đầu dòng là giờ nhưng số sai ("25h Ăn khuya", "7h99 Ăn sáng") → dòng đó báo "Giờ chưa đúng nên sẽ lưu không có giờ", vẫn thêm được.
  [v1.5.1] "7h5 Ăn sáng" → "Giờ chưa rõ (gõ 7h05 hoặc 7h50), nên sẽ lưu không có giờ". "7.30 Cà phê", "7.30 Củ Chi" → 07:30; "7.300 tiền xe", "1.5tr đặt cọc",
  "2.50 triệu cọc", ngày "20.10 Tặng hoa" để nguyên chữ.
- **AC-35.2** Mất mạng → báo, chữ còn nguyên. Bấm dồn chỉ thêm một lần. Quá 80 ký tự một dòng, quá 30 dòng, hoặc quá 100 mục → báo, không lưu dòng nào.

### US-36 Đã chốt ngày đi rồi [R2, v1.5]
- **AC-36.1** Given "Đã biết đi đâu" + "Đã chốt ngày đi rồi", nhập "Nhậu ốc thứ 7", chạm 16, When bấm "Tạo chuyến đi", Then tới S2 với tin mời không nói "chọn ngày";
  mở kèo thấy thẻ "Đã chốt" và đủ 4 tab, thêm khoản chi được ngay.
- **AC-36.2** Chọn hai khoảng ngày hoặc hai chỗ ở → báo tại ô, không tạo kèo; gọi thẳng action → `VALIDATION`.

### US-37 Xóa tên khỏi kèo [R1, R12, v1.5.1]
- **AC-37.1** Người tạo ở cuối S3 hoặc S6 bấm "Xóa tên khỏi kèo", chạm "Bấm Nhầm" → hỏi "Xóa tên Bấm Nhầm khỏi kèo?" và nói rõ ngày, chỗ ở người đó đã
  chọn cũng mất. Đồng ý → mất tên, số người giảm, hoạt động ghi "Hùng xóa tên Bấm Nhầm khỏi kèo". Bảng không có tên người tạo. Thành viên thường
  không thấy nút này.
- **AC-37.2** Tên đang được chia tiền → "Cần bỏ Linh khỏi các khoản chi trước khi xóa khỏi kèo." ngay trong hộp hỏi, không xóa gì. Đã có lần chuyển
  tiền → "Linh đã có giao dịch chuyển tiền nên không xóa được."
- **AC-37.3** Ở máy đã tạo ra tên, "Sửa tên" có dòng "Không đi nữa? Xóa tên này khỏi kèo" → xóa xong mở "Bạn là ai trong nhóm?". Người tạo kèo không có dòng này.
- **AC-37.4** Bỏ Linh khỏi khoản chi rồi xóa tên → lịch sử khoản đó vẫn ghi "Linh", không thành "Ai đó".
- **AC-37.5** Xóa tên "Linh", máy khác vào kèo bằng tên "Linh" và nhập tài khoản → người phải chuyển cho Linh thấy cảnh báo "Tên Linh từng bị xóa rồi thêm lại
  vào kèo…" trên thẻ trong 48 giờ.
- **AC-37.6** Đang mở form khoản chi mà một tên bị xóa khỏi kèo → tên đó tự rời phần chia, số tiền đang gõ còn nguyên, lưu được. Chạm đúp vào tên trong
  bảng chỉ mở hộp hỏi, không xóa luôn.

### US-38 Trang quản lý [R20, v1.6]
- **AC-38.1** Máy chưa nhập mã mở `/quan-ly` → chỉ thấy ô "Mã quản trị". Nhập sai → "Không tìm thấy kèo này". Chưa đặt `ADMIN_KEY` → luôn là trang đó.
- **AC-38.2** Nhập đúng → "Quản lý Góp Kèo" với tổng quan, kèo mới theo tuần, danh sách kèo; tải lại không phải nhập nữa (30 ngày).
- **AC-38.3** Chạm một kèo → thấy từng người và số máy ("chưa mở bằng tên này" khi chưa máy nào dùng). Không có số tiền, số tài khoản, link kèo.
- **AC-38.4** Kèo tên "Test …" ghi "kèo thử" và không làm tăng các số ở tổng quan.

## D. Chung (mọi màn)
- **AC-G.1** Chấm đỏ không bao giờ hiện trên tab đang mở (E3).
- **AC-G.2** Ở 360px không có cuộn ngang; số tiền và ₫ không bị tách dòng.
- **AC-G.3** Mọi nút có vùng chạm ≥ 44px; axe không có lỗi serious/critical.
- **AC-G.4** Màn tiền (S7–S11) không có chữ "nè", "nha".
- **AC-G.5** Không trang nào hỏi đăng ký, mật khẩu, số điện thoại.
- **AC-G.6** Quay lại tab trình duyệt sau khi người khác thay đổi → trang tự cập nhật (≤ 1 lần tải lại).
- **AC-G.7** Nút "Đổi vai" và màn Demo của prototype không có trong sản phẩm (E8).
- **AC-G.8** Given 10 kèo đã được tạo từ cùng một IP trong 1 giờ (kể cả khác thiết bị), When tạo kèo thứ 11,
  Then báo "Bạn thao tác hơi nhanh, đợi chút nhé." và không tạo; IP khác vẫn tạo được. Tương tự 30 tên mới/IP/giờ,
  và 30 thiết bị mới/IP/giờ (máy chưa có cookie chọn tên hay tạo kèo); máy đã có cookie không bị tính.
- **AC-G.9** DB không có cột nào chứa IP gốc; log server không có IP, số TK, token.
