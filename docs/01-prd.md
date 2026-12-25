# PRD — Góp Kèo v1

Trạng thái: Bước 7, đã chốt Q1–Q14 (2026-10-24) + 5 bổ sung bảo mật/minh bạch, chờ GATE. Ký hiệu `(Qn)` = quyết định đã chốt, xem STATUS.
Nguồn: [00-brief.md](00-brief.md), màn hình chuẩn [design/screens/](design/screens/) (P01–P21),
[design/tokens.md](design/tokens.md), [design/decisions.md](design/decisions.md).
Mọi số tiền là **số nguyên VND**, hiển thị dấu chấm nghìn + " ₫", không xuống dòng giữa số và ₫.

## 1. Mục tiêu
Một đường link gửi vào nhóm Zalo, không cần đăng ký. Qua link đó cả nhóm vote ngày và chỗ để chốt kèo,
ghi lại ai đã trả khoản gì, và mỗi người nhận mã VietQR có sẵn đúng số tiền mình nợ.

Chỉ số thành công (sau chuyến đi thật đầu tiên, đo ở Bước 20):
| # | Chỉ số | Cách đo |
|---|---|---|
| M1 | Chốt kèo trong ≤ 2 ngày | `trips.closed_at − trips.created_at` |
| M2 | ≥ 85% thành viên đã vote trước khi chốt (≈ 6/7) | thành viên có ≥ 1 vote / tổng thành viên lúc chốt |
| M3 | Người tạo nhắc vote ≤ 1 lần | tự khai ở phiếu hỏi Bước 20 |
| M4 (Q8) | ≥ 80% số lần chuyển được đánh dấu "đã trả" trong 48 giờ (thay cho "≥ 5/6 người") | mốc bắt đầu = lúc người nhận đã có tài khoản và khoản chi cuối cùng được ghi; đếm dòng chuyển đã trả hết |
| M5 | 0 lần có người thắc mắc lại số tiền trong nhóm | phiếu hỏi Bước 20 |
| M6 | Trong 1 tháng có ≥ 1 người khác tạo kèo mới | phiếu hỏi + đếm kèo |
| M7 | Mở link từ Zalo trên Android tầm trung qua 4G thấy nội dung ≤ 3 giây | LCP đo ở Bước 17 (Lighthouse mobile, 4G chậm) và thử thật ở Bước 18 |

## 2. Người dùng
- **Người tạo kèo** (Hùng): tạo kèo, chốt kèo, thường ứng tiền, cần "đòi hộ".
- **Người tham gia**: Tuấn (lười đọc), Mai (đòi minh bạch), người lớn tuổi (Android cũ, chỉ biết Zalo
  và app ngân hàng).
- **Người xem chưa chọn tên**: mở link nhưng chưa chạm tên mình. Xem được kèo và chi tiêu, chưa thấy số TK.

Danh tính: không tài khoản. Mỗi trình duyệt có một "mã thiết bị" (cookie). Chọn tên trong kèo = gắn
thiết bị đó với một **thành viên** của kèo. Một thiết bị chỉ là một thành viên trong một kèo.

## 3. Phạm vi v1 — user story

Ưu tiên: **Must** = phải có để ra mắt; **Should** = nên có, cắt được nếu trễ.

### A. Chốt kèo
| ID | Story | Màn | Ưu tiên |
|---|---|---|---|
| US-01 | Là người tạo, tôi tạo kèo với tên kèo, tên mình, vài khoảng ngày (lịch, chọn nhiều ngày, sang được tháng sau) và 0–6 chỗ (tên, giá/đêm và link tùy chọn), không cần đăng ký. | S1 | Must |
| US-02 | Là người tạo, tôi copy link hoặc tin mời soạn sẵn để gửi vào nhóm Zalo. | S2 | Must |
| US-03 | Là người nhận link, tôi mở link trong Zalo là thấy kèo (ngày, chỗ, số phiếu, ai vote) mà không phải nhập gì. | S3, S6 | Must |
| US-04 | Là người tham gia, tôi chạm một lựa chọn là lưu vote; lần đầu app hỏi "Bạn là ai?" (chạm tên có sẵn hoặc gõ tên mới), sau đó thấy "Đã lưu lựa chọn của …" và "bạn đã chọn". | S3, S4 | Must |
| US-05 | Là người trong kèo, tôi thấy ai chưa vote và copy được tin nhắc người chưa chọn. | S3 | Should |
| US-06 | Là người tạo, tôi chốt kèo (mặc định phương án nhiều phiếu nhất); thẻ tóm tắt (ngày, chỗ, ai đi) ghim ở đầu trang và vote đóng lại. | S5, S6 | Must |
| US-07 (Q7) | Là người tạo, tôi mở lại vote sau khi chốt (phiếu cũ giữ nguyên, thẻ ghim gỡ đi). | S6 | Should |
| US-08 | Là người tạo, tôi sửa tên kèo, thêm/bớt ngày và chỗ khi chưa chốt. Bớt một lựa chọn thì phiếu của nó mất. | S1 (chế độ sửa) | Should |

### B. Chi tiêu
| ID | Story | Màn | Ưu tiên |
|---|---|---|---|
| US-09 | Là người trong kèo, tôi ghi một khoản chi: số tiền, cho việc gì, ai đã trả, chia cho ai (mặc định cả nhóm). Trước khi lưu tôi thấy mỗi người phải trả bao nhiêu, ai không bị tính, và câu làm tròn khi chia lẻ. | S7 | Must |
| US-10 | Là người trong kèo, tôi xem bảng chi tiêu: từng khoản (ai trả, chia mấy người, mỗi người bao nhiêu) và ai trả thêm, ai nhận lại (còn cần trả / được nhận lại). | S8 | Must |
| US-11 | Là người có quyền **[Q3]**, tôi sửa hoặc xóa một khoản chi; mọi số dư tự tính lại; ai bị ảnh hưởng thấy thông báo "X vừa sửa khoản Y", phần của mình trước/sau, và lịch sử sửa của khoản đó. | S8 (P11) | Must |

### C. Trả tiền
| ID | Story | Màn | Ưu tiên |
|---|---|---|---|
| US-12 | Là người được nợ, tôi nhập tài khoản nhận tiền (ngân hàng, số TK, tên chủ TK gõ có dấu cũng được). Tôi xóa được tài khoản này. | S9 | Must |
| US-13 | Là người nợ, tôi thấy mình nợ ai bao nhiêu (mỗi người nhận một thẻ), mã VietQR đã điền sẵn số TK, số tiền, nội dung; tôi lưu được ảnh QR và copy số TK, số tiền, nội dung. | S10 | Must |
| US-14 | Là người nợ, tôi bấm "Mình đã chuyển … cho …" để đánh dấu đã trả, và hoàn tác được nếu bấm nhầm. | S10 (P14) | Must |
| US-15 | Là người được nợ, tôi thấy ai đã trả mình, ai chưa, và số tiền còn lại. | S11 | Must |
| US-16 | Là người được nợ, tôi xem trước tin nhắc (gửi cả nhóm hoặc nhắn riêng từng người, kiểu nhẹ nhàng hoặc ngắn gọn), sửa câu chữ, rồi copy để dán vào Zalo. | S11 (P20, P21, P16) | Must |
| US-17 | Là người trong kèo, tôi thấy tiến độ trả nợ của cả nhóm (số lần chuyển đã xong / tổng, số tiền). | S6, S11 | Must |
| US-18 (Q6) | Khi một khoản chi bị sửa sau khi đã có người trả, người trả thừa thấy mình "được hoàn lại" bao nhiêu và ai hoàn; người phải hoàn thấy dòng "Hoàn lại cho …" ở tab Trả tiền như một khoản nợ bình thường. | S8 (P11), S10 | Must |
| US-19 (Q13) | Là người được nợ, tôi đánh dấu "Đã nhận" cho một người (ví dụ họ trả tiền mặt) và hoàn tác được. | S11 | Should |
| US-21 | Là người được nợ, khi ai đó đánh dấu "đã chuyển" cho tôi mà tôi chưa thấy tiền, tôi bấm "Chưa nhận được" để hủy lần đánh dấu đó; người trả thấy dòng quay lại "chưa trả" kèm lý do. | S11, S10 | Must |
| US-22 | Là người nợ, tôi thấy app đã gộp các khoản thế nào: dòng giải thích dưới thẻ đầu và "Xem chi tiết" mở ra phần của tôi theo từng khoản chi và vì sao tôi chuyển cho người này. | S10 | Must |
| US-23 | Là người được nợ, tài khoản nhận tiền của tôi không bị người khác đổi lén: máy mới chọn tên tôi phải đợi 24 giờ mới đổi được tài khoản, người nợ được cảnh báo khi tài khoản vừa đổi, và cả nhóm thấy mỗi lần lưu tài khoản. | S9, S10, hoạt động | Must |
| US-20 | Là người mới mở link sau khi đã có chi tiêu, tôi bấm "Xem mình cần trả bao nhiêu", chạm tên mình và thấy ngay số tiền + QR. | S6 (P18), S4 (P19) | Must |
| US-29 | Là người trong kèo đã chốt, tôi ghim ghi chú (giờ tập trung, đồ cần mang) và link album ảnh để cả nhóm mở kèo là thấy. | S6 | Should |
| US-30 | Là người trong kèo, tôi cùng cả nhóm lên lịch trình theo từng ngày (mấy giờ, làm gì, ở đâu, ai lo) và danh sách cần chuẩn bị, thêm bớt sửa được. | S12 | Must |
| US-31 | Là người gõ nhầm tên lúc vào kèo, tôi sửa được tên mình mà không mất phiếu hay khoản chi. | S3, S6 | Should |
| US-32 | Là người đã vào kèo, tôi mở trang chủ là thấy các kèo của mình, không phải lục lại link trong Zalo. | Trang chủ | Should |
| US-33 | Là người tạo mà nhóm còn phân vân nhiều nơi, tôi đưa ra từng nơi kèm ngày riêng (Vũng Tàu 8–10/1, Đà Lạt 9–10/1), cả nhóm chọn một lần là ra cả nơi đi và ngày. | S1, S3, S5, S6 | Should |
| US-34 | Là người thấy một lịch trình hay trên TikTok, Facebook, tôi dán link vào đầu tab Lịch trình cho cả nhóm xem. | S12 | Should |
| US-35 | Là người đã nghĩ sẵn cả ngày, tôi ghi nhiều việc một lúc, mỗi dòng một việc, có giờ hay không cũng được. | S12 | Should |
| US-36 | Là người tạo mà nhóm đã hẹn xong trên Zalo (hoặc đang ngồi ăn), tôi ghi luôn ngày đi, kèo mở sẵn Lịch trình, Chi tiêu, Trả tiền, không phải bày ra bình chọn. | S1, S2, S6 | Must |
| US-37 | Là người tạo kèo, tôi xóa được tên bạn bè bấm nhầm hoặc người không đi nữa, để không bị đếm dư người và chia tiền sai. | S3, S6 | Should |
| US-38 | Là chủ dự án, tôi mở một trang riêng trên điện thoại để biết có bao nhiêu kèo thật, đi tới bước nào, có ai quay lại dùng không. | `/quan-ly` | Should |

### D. Không làm ở v1
Giữ toàn bộ "Không làm" của brief (không app cài đặt, không đăng ký/OTP, không giữ tiền hay đối soát
ngân hàng, không chat, không đặt phòng/bản đồ, không ngoại tệ/tiếng Anh/Zalo Mini App/quỹ chung). Thêm:
- (Q14) Không chia không đều (theo tỷ lệ hay số tiền riêng từng người). Chỉ chia đều cho những người được chọn.
- (Q14) Không mở thẳng app ngân hàng bằng deeplink (chưa tìm được tài liệu chính thức; xem ghi chú §8).
- Không trả một phần: đánh dấu "đã chuyển" là trả hết dòng đó.
- Không gửi tin nhắn, thông báo đẩy, email.
- (Q14) Không xóa kèo ở v1; chỉ xóa được tài khoản nhận tiền của chính mình.
- Không thời gian thực: trang tự tải lại khi quay lại tab trình duyệt và sau mỗi thao tác.

## 4. Quy tắc nghiệp vụ

### R1. Thành viên và danh tính
- Kèo có 1–20 thành viên (Q10). Tên 1–30 ký tự, phải có ít nhất 1 chữ hoặc số. Hai tên trùng nhau nếu giống nhau
  sau khi bỏ dấu (đ → d), viết thường và **bỏ mọi ký tự không phải chữ a–z hay số** (khoảng trắng, dấu câu, ký hiệu,
  emoji): "Tuấn" = "tuan" = "Tuấn." = "T.u.a.n 😀" = "tu an". Chống tạo tên gần giống để ghi khoản chi giả.
- **Nhãn "mới":** thành viên vào kèo chưa tới 48 giờ có nhãn nhỏ "mới" cạnh avatar ở mọi chỗ hiện avatar (trừ
  người tạo kèo), để cả nhóm dễ nhận ra tên lạ vừa xuất hiện.
- Người tạo là thành viên đầu tiên (thứ tự vào kèo = 1).
- **(Q5) Trùng tên / đổi máy:** ở "Bạn là ai?", tên đã có máy khác chọn vẫn chạm được, nhưng
  app hỏi lại "Tên Tuấn đang được dùng trên một máy khác. Đây là bạn trên máy mới?". Đồng ý thì cả hai
  máy cùng là Tuấn, và kèo ghi một dòng hoạt động "Tuấn vừa mở kèo trên một máy khác" mà ai cũng thấy.
  Gõ tên mới trùng tên đã có → gợi ý "Bạn là Tuấn này à?" thay vì tạo tên thứ hai.
- "Không phải bạn?" (dòng "Bạn là … · Sửa tên · Không phải bạn?" ở S3, S6) = bỏ gắn tên trên máy này
  rồi mở luôn "Bạn là ai trong nhóm?" để chọn lại (v1.5.1). Có cả sau khi chốt kèo, vì nhiều người dùng chung máy.
- "Sửa tên" cạnh "Không phải bạn?" (v1.3): sửa tên của chính mình, theo cùng luật tên và luật trùng tên ở trên; hoạt động ghi "Tuán đổi tên
  thành Tuấn". Phiếu, khoản chi, tài khoản gắn theo thành viên nên giữ nguyên. Chỉ hiện và chỉ
  làm được ở **máy đã tạo tên** (R12): nếu không, máy lạ nhận tên "Hùng" có thể đổi tên đó đi rồi lập "Hùng" giả để né 24 giờ.
- **Xóa tên khỏi kèo (v1.5.1, US-37):** cho tên bấm nhầm hoặc người không đi nữa. Người tạo kèo xóa ở cuối S3 / S6 ("Xóa tên khỏi kèo", chọn
  tên trong bảng); máy đã tạo ra tên tự xóa ở cuối bảng "Sửa tên". Hỏi lại trước khi xóa, vì ngày và chỗ ở người đó đã chọn mất luôn. Tên người
  tạo kèo không ai xóa được. **Dính tiền thì không xóa:** đang là người trả hay được chia ở một khoản chi (báo "Cần bỏ Linh khỏi các khoản chi
  trước khi xóa khỏi kèo"), đã có lần chuyển tiền (kể cả đã hoàn tác), đã ghi hoặc sửa khoản chi, hoặc đang có tài khoản nhận tiền. Khoản
  chi đã xóa mà còn phần của người đó thì gỡ phần đó, lịch sử vẫn ghi đủ tên và số. Hoạt động ghi "Hùng xóa tên Linh khỏi kèo"; các dòng hoạt
  động cũ của người đó vẫn còn, vẫn ghi đúng tên. Thứ tự vào kèo dồn lại nên xóa rồi thêm bao nhiêu lần vẫn đủ 20 chỗ.
- Máy chưa chọn tên: đầu S3 và S6 có dòng "Bạn chưa chọn tên · Chọn tên của bạn", mở "Bạn là ai?" chỉ để gắn tên
  (không thêm hay bỏ phiếu). Chọn xong thấy ngay phiếu cũ và quyền của tên đó, không cần tải lại trang.
- Màu avatar theo thứ tự vào kèo, 7 màu trong tokens; (Q10) từ người thứ 8 lặp lại từ đầu.
  Chữ trên avatar: chữ cái đầu; trùng chữ đầu với người khác thì 2 chữ ("Th").

### R2. Vote và chốt
- Giá chỗ ở không bắt buộc, tối thiểu 1.000 ₫/đêm. Bỏ trống hoặc gõ toàn số 0 = chưa có giá, không hiện giá.
- **Một lựa chọn ngày** = ngày đi + ngày về (v1.5). "Đi nhiều ngày" (mặc định): chạm ngày đi rồi chạm ngày về, app tô cả dải; chỉ chạm một
  ngày là đi trong ngày đó. "Đi trong ngày": mỗi ngày chạm là một lựa chọn riêng, nên T7 16/1 và CN 17/1 là hai lựa chọn. App **không tự gộp**
  ngày liền nhau. Chạm vào một lựa chọn, hoặc bấm "Bỏ" ở danh sách dưới lịch, thì bỏ nó. Khoảng mới trùm lên lựa chọn cũ thì thay lựa chọn cũ.
  Tối đa 10 lựa chọn ngày, mỗi lựa chọn dài tối đa 14 ngày, không chọn ngày trong quá khứ.
- **Hai tình huống ở S1 (v1.5).** "Đã biết đi đâu" (mặc định): hỏi "Đi đâu? / Tên chuyến đi" một lần. "Đang phân vân nhiều nơi": mỗi nơi một thẻ
  gồm tên, ngày và chỗ ở của nơi đó; "Tên chung của kèo" để trống thì app ghép tên các nơi ("Vũng Tàu, Đà Lạt hay Đà Nẵng"; dài quá 60 ký tự thì
  "Vũng Tàu hay 2 nơi khác"). Đổi qua lại không mất gì đã nhập.
- **Đã chốt ngày đi rồi (v1.5, US-36).** Chỉ ở "Đã biết đi đâu": chọn đúng 1 khoảng ngày và 0–1 chỗ ở, tạo xong kèo **đã chốt** ngay, mở đủ 4 tab.
  Người tạo vẫn "Chọn lại ngày đi" được như mọi kèo đã chốt.
- **Phân vân nhiều nơi (v1.4, US-33).** Người tạo chọn "Đang phân vân nhiều nơi" thì mỗi lựa chọn là **nơi đi + khoảng ngày**.
  Tên nơi 1–40 ký tự, tối đa 6 nơi, vẫn tối đa 10 lựa chọn. Hai nơi được trùng ngày; cùng một nơi thì không. Đã ghi tên thì nơi nào cũng
  phải có tên. Đổi tên nơi giữ nguyên phiếu; bỏ nơi thì phiếu của nó mất. Chốt một lựa chọn là chốt cả nơi đi và ngày.
  Thứ tự nơi đi ở mọi màn là thứ tự người tạo nhập (v1.5).
- **Chỗ ở thuộc nơi đi (v1.5).** Kèo nhiều nơi: mỗi chỗ ở thuộc đúng một nơi đi, tối đa 6 chỗ mỗi nơi và 10 chỗ cả kèo; đổi tên nơi thì chỗ ở đi
  theo và giữ lượt chọn; bỏ nơi thì chỗ ở của nó mất. S3 gom ngày và chỗ ở theo từng nơi. S5 chỉ hiện chỗ ở của nơi đang chọn, cùng "Chưa chọn
  chỗ ở"; server từ chối chốt chỗ ở của nơi khác. Chỗ ở của kèo tạo trước v1.5 chưa rõ thuộc nơi nào thì hiện riêng và chốt với nơi nào cũng được;
  sửa kèo thì app gắn vào nơi có tên nằm trong tên chỗ ở, không thấy thì vào nơi đầu tiên.
- **Lượt chọn của người tạo (v1.5).** Tạo kèo xong, người tạo được tính là đã chọn mọi ngày (mọi nơi) mình vừa đưa ra; chạm để bỏ. Không tự chọn
  chỗ ở. Lựa chọn thêm sau ở "Sửa kèo" thì không tự chọn.
- Vote nhiều lựa chọn được, chạm lại để bỏ. Lưu ngay mỗi lần chạm.
- "Đã vote" = có ít nhất 1 phiếu (ngày hoặc chỗ). Dòng đầu: "4/7 người đã chọn · bạn chưa chọn".
- Trên màn hình không dùng chữ "vote", "phiếu", "số dư", "nợ": dùng "chọn", "N người chọn", "cần trả", "được nhận lại" (v1.4, để ai
  chưa dùng app bao giờ, kể cả người lớn tuổi, cũng hiểu). "Vote"/"phiếu" trong tài liệu này là tên gọi kỹ thuật.
- "★ Nhiều người chọn nhất" gắn cho mọi lựa chọn có số phiếu cao nhất (> 0) trong nhóm ngày hoặc nhóm chỗ (kèo nhiều nơi: nhóm chỗ của
  từng nơi); hòa thì gắn cả hai. Cả nhóm bằng phiếu nhau, hoặc chỉ có một lựa chọn, thì không gắn (v1.5).
- Chỉ người tạo chốt kèo. Chọn đúng 1 ngày; chọn 1 chỗ nếu kèo có chỗ (trừ kèo nhiều nơi). Mặc định: nhiều phiếu nhất, hòa thì
  lựa chọn đứng trước (ngày sớm hơn, nơi hay chỗ được thêm trước). Kèo nhiều nơi: chỗ ở nhiều phiếu nhất của nơi đang chọn, chưa ai chọn thì
  "Chưa chọn chỗ ở".
- "Ai đi" trên thẻ chốt = tất cả thành viên của kèo (kể cả người vào sau khi chốt).
- Sau khi chốt: không vote được nữa; vẫn vào kèo (chọn tên) và ghi chi tiêu được.
- **App theo giai đoạn (v1.4).** Chưa chốt: chỉ có màn chọn ngày, không có thanh tab; khoản chi đầu tiên chưa ghi được
  (`NOT_CLOSED`), vì chưa biết đi đâu, ngày nào thì chưa có gì để chi. Chốt xong: hiện Lịch trình, Chi tiêu, Trả tiền. Kèo đang chọn
  mà **đã có** khoản chi (kèo cũ, hoặc chốt rồi mở lại) thì vẫn ghi tiếp và vẫn thấy đủ các tab; đã có mục lịch trình thì vẫn thấy
  tab. Mở thẳng link các tab khi chưa tới lúc: "Kèo chưa chốt" và nút về trang chọn ngày. Lúc tab Chi tiêu chưa mở, hoạt động
  của kèo nằm ở cuối màn chọn ngày, dưới "Xem hoạt động của kèo" (R9, R12).

### R3. Chia một khoản chi (Q1)
Dán hoặc gõ bằng bàn phím đầy đủ thì ô tiền nhận cả "150k", "1tr5", "1,5tr", "2,8 triệu", "500 nghìn", "300 ngàn", "2 củ" (điện thoại hiện bàn phím số, dùng chip gợi ý).
Chia đều cho n người được chọn (1 ≤ n ≤ 20). Khoản chi 1.000 ₫ – 500.000.000 ₫.
1. Nếu số tiền chia hết cho n: mỗi người = số tiền / n.
2. Nếu không: mỗi người = số tiền / n **làm tròn đến 1.000 ₫** (từ 500 trở lên làm tròn lên); **người trả**
   chịu phần chênh (phần của người trả = số tiền − tổng phần của những người còn lại). Nếu người trả không
   nằm trong danh sách chia, người chịu chênh là người vào kèo sớm nhất trong danh sách chia.
3. Nếu làm tròn khiến phần người chịu chênh bị âm (số tiền nhỏ, nhiều người), dùng làm tròn xuống đến
   1.000 ₫ thay vì làm tròn gần nhất.
4. Nếu mỗi phần dưới 1.000 ₫ (số tiền < 1.000 × n), không làm tròn: chia đến từng đồng, phần dư vài đồng
   tính cho người chịu chênh.

Câu thay dòng giữ chỗ ở S7 (E7), hiện **khi chia lẻ**:
> "Chia lẻ nên làm tròn đến 1.000 ₫: 86.000 ₫ mỗi người, riêng Tuấn (người trả) 84.000 ₫."

Ví dụ 600.000 ₫ chia 7, Tuấn trả: 6 người × 86.000 + Tuấn 84.000 = 600.000.

### R3a. Chia không đều (v1.1, slice 07; câu chữ v1.4)
Trong danh sách chia, có thể nhập **số riêng** cho vài người (số nguyên đồng, > 0). Người có số riêng trả đúng số
đó; phần còn lại (số tiền − tổng số riêng) chia đều cho những người còn lại theo R3. Người trả có số riêng thì
người chịu chênh là người vào kèo sớm nhất trong nhóm còn lại. Mặc định không có ô số riêng (chia đều một chạm);
"Chia thế nào?" có hai lựa chọn "Chia đều" (mặc định) và "Chia không đều"; chọn "Chia không đều" mới hiện, kèm ví dụ
"Lan chỉ uống nước 10.000 ₫". Quay lại "Chia đều" thì bỏ qua số đã nhập. Không lưu được, báo tại ô "Chia cho ai?", khi:
- tổng số riêng lớn hơn số tiền: "Các phần đã nhập cộng lại X, nhiều hơn số tiền Y.";
- còn lại bằng 0 mà vẫn có người chia đều: "Các phần đã nhập vừa hết Y, không còn để chia cho A, B. Bỏ chọn họ hoặc nhập số nhỏ hơn.";
- ai cũng có số riêng mà tổng khác số tiền: "Các phần cộng lại phải bằng Y, còn thiếu Z."

Ví dụ bia 400.000 ₫ cho Hùng, Tuấn, Mai; Tuấn 2 suất 200.000 → Hùng 100.000, Mai 100.000. Lịch sử sửa có dòng
"Phần riêng của Tuấn: không có → 200.000 ₫". Số dư, gộp nợ vẫn chỉ đọc phần của từng người nên không đổi.

### R4. Số dư
Số dư của một người = tổng tiền người đó đã trả cho các khoản chi − tổng phần của người đó.
Tổng số dư cả nhóm luôn bằng 0. Khoản chi đã xóa không tính. Màn hình hiện số **còn lại** sau những lần đã chuyển (v1.4): "cần trả x",
"được nhận lại x", "đã xong" (đã chuyển hoặc nhận đủ), "không cần trả" (số dư bằng 0). Vừa cần trả vừa được hoàn (sửa khoản sau khi đã chuyển)
thì hiện **cả hai**, không bù trừ, vì là hai lần chuyển với hai người. S10 ghi "Tổng bạn được nhận lại" (cả phần đã nhận). Ảnh "Chốt sổ" vẫn ghi theo số dư.

### R5. Kế hoạch chuyển tiền (gộp nợ) (Q2)
Mục tiêu: mỗi người nợ chuyển cho **ít người nhất**, thường là 1. Kế hoạch tính lại từ dữ liệu mỗi lần
xem, theo thứ tự cố định, nên ai xem cũng ra cùng một kết quả.

Thứ tự: người nợ xếp theo số nợ giảm dần, bằng nhau thì ai vào kèo trước đứng trước. Người được nợ
cũng vậy theo số được nhận.

1. **Kế hoạch gốc** (chỉ từ số dư, chưa tính ai đã trả): lần lượt từng người nợ, giao cho **người được
   nợ đầu tiên còn đủ chỗ** nhận hết số nợ của họ. Không ai đủ chỗ thì chia ra cho những người được nợ
   còn chỗ, theo thứ tự.
2. **Giữ cặp đã trả**: với mỗi cặp đã có tiền chuyển (A đã chuyển cho B), giữ cặp đó trước, tối đa bằng
   số đã chuyển, số A còn nợ và số B còn được nhận.
3. Phần còn lại đi theo kế hoạch gốc (trừ phần đã giữ ở bước 2), rồi phần dư cuối cùng chia theo cách ở bước 1.
4. Mỗi cặp: **còn phải chuyển = kế hoạch − đã chuyển**. Nếu âm thì người nhận phải **hoàn lại** phần
   chênh cho người đã chuyển (US-18, **[Q6]**). Mỗi cặp chỉ có một chiều hoàn lại: chuyển rồi hoàn đủ mà không còn kế hoạch thì
   tính theo chiều chuyển xảy ra trước.

Hệ quả: khi không ai sửa chi tiêu, đánh dấu đã trả không làm thay đổi các dòng khác.
Với dữ liệu mẫu (Homestay 2.800.000 Hùng trả chia 7; Hải sản 2.450.000 Linh trả chia 7; Bia 600.000
Tuấn trả chia 5 trừ Mai, Thảo), kế hoạch là 6 lần chuyển: Nam → Hùng 870.000, Khoa → Hùng 870.000,
Tuấn → Hùng 190.000, Mai → Linh 750.000, Thảo → Linh 750.000, Tuấn → Linh 80.000. Khớp prototype.
Ca sửa Bia (P11): lúc Bia còn chia 6 (có Mai), kế hoạch gốc cho Mai → **Hùng** 850.000. Mai chuyển xong, Bia sửa
thành chia 5 → giữ cặp Mai → Hùng ở mức 750.000 → **Hùng hoàn lại cho Mai 100.000 ₫**. Prototype P11 đã sửa theo.

**Giải thích gộp nợ ở S10** (US-22): dưới thẻ đầu có một câu và "Xem chi tiết". Nhiều người đã ứng tiền: "Nhiều người đã
trả tiền chung. App tính gộp để bạn chuyển ít lần nhất."; chỉ một người: "Đây là phần của bạn ở tất cả các khoản, cộng lại.",
đã chuyển một phần thì "Đây là phần còn lại của bạn, đã trừ số bạn đã chuyển."; vừa nhiều người ứng vừa đã chuyển một phần thì câu
đầu thêm "Số này đã trừ phần bạn đã chuyển." (v1.5.1). Mở ra (bottom sheet) thấy:
- Phần của tôi theo từng khoản: "Homestay 2.800.000 ₫ · Hùng trả · phần bạn 400.000 ₫", "Hải sản tối … 350.000 ₫",
  "Bia … phần bạn 120.000 ₫" (khoản tôi không bị tính: "không tính bạn").
- Tôi đã trả cho các khoản: "Bạn đã trả: 0 ₫" (hoặc liệt kê khoản tôi trả).
- Tổng: "Tổng phần của bạn 870.000 ₫ − bạn đã trả 0 ₫ = bạn cần chuyển 870.000 ₫".
- Các dòng chuyển của tôi: "Chuyển cho Hùng 870.000 ₫". Đã chuyển một phần thì ghi cả phép trừ: "Chuyển cho Hùng 320.000 ₫ − đã chuyển
  270.000 ₫ = còn 50.000 ₫"; chuyển đủ rồi thì "Chuyển cho Linh 80.000 ₫ · đã chuyển đủ"; người nhận từng chuyển ngược lại thì
  "Chuyển cho Hùng 300.000 ₫ + Hùng đã chuyển bạn 100.000 ₫ = còn 400.000 ₫" (v1.5.1).
- Câu giải thích: "Thay vì chuyển riêng cho từng người đã trả, app gom lại để mỗi người chuyển ít lần nhất. Tổng
  tiền không đổi."

### R6. Đánh dấu đã trả
- Người nợ bấm "Mình đã chuyển X ₫ cho Y" ở thẻ của dòng đó → ghi 1 lần chuyển bằng đúng số còn phải
  chuyển. Nếu số trên màn đã cũ (ai đó vừa sửa chi tiêu), app báo "Số tiền vừa thay đổi" và hiện số mới.
- Hoàn tác: chỉ người đã đánh dấu. Lần chuyển bị hoàn tác vẫn nằm trong hoạt động (gạch ngang).
- **"Chưa nhận được"** (US-21): người nhận bấm ở một lần chuyển do **người trả** đánh dấu (`sent`) trên dòng của
  mình → xác nhận "Bạn chưa thấy 870.000 ₫ từ Khoa trong tài khoản?" → lần chuyển bị hủy (lý do "người nhận báo
  chưa nhận được"), ghi hoạt động "Hùng báo chưa nhận được 870.000 ₫ từ Khoa". Dòng của Khoa quay lại "Chưa
  chuyển", thẻ S10 của Khoa hiện "Hùng báo chưa nhận được khoản bạn đánh dấu lúc 21:40. Kiểm tra lại trong app
  ngân hàng rồi hỏi Hùng trong Zalo." Không áp dụng cho lần do chính người nhận đánh dấu "Đã nhận" (cái đó dùng hoàn tác).
- (Q13) Người được nợ bấm "Đã nhận" ở dòng "Chưa trả bạn" → ghi 1 lần chuyển như trên,
  ghi rõ "Hùng đánh dấu đã nhận".
- Dòng chuyển đã trả hết hiện "Đã chuyển · giờ" ở cả hai phía. Nhãn nhắc ở S11: "'Đã chuyển' do người
  trả tự đánh dấu. Bạn nên kiểm tra lại trong app ngân hàng." (chỉ khi có ít nhất một dòng mà lần chuyển gần nhất do người trả tự đánh dấu)

### R7. Tiến độ cả nhóm
"Cả nhóm đã trả · Xong a/b lần chuyển · x / y ₫" (chưa ai trả đồng nào: "Chưa ai trả"): b = số dòng trong kế hoạch (kể cả dòng hoàn lại),
a = số dòng còn phải chuyển = 0, y = tổng kế hoạch, x = tổng đã chuyển (mỗi dòng tính tối đa bằng kế hoạch).

### R8. Tài khoản nhận tiền và VietQR
- Ngân hàng chọn từ danh sách ngân hàng hỗ trợ VietQR (mã BIN 6 số, lưu sẵn trong mã nguồn):
  8 chip phổ biến và ô tìm không dấu theo tên hoặc mã quen (AC-12.8).
- Số TK: 4–19 chữ số (bỏ khoảng trắng khi lưu). Tên chủ TK: tự đổi sang IN HOA không dấu, chỉ A–Z và khoảng trắng.
- **(Q4) Ai thấy số TK:** chỉ người **đã chọn tên** trong kèo; người mở link chưa chọn tên không thấy.
  Ở S11 của chính mình hiện dạng rút gọn "MB Bank ···2222". Câu ở S9 đổi thành:
  "Chỉ người trong nhóm đã chọn tên mới thấy số tài khoản này. Bạn xóa được bất cứ lúc nào."
- Máy nhớ tài khoản gần nhất (trên chính máy đó, không lưu lên server) để điền sẵn ở kèo sau, có dòng báo và nút "Xóa trắng" phòng khi mượn máy (v1.5).
- Mã QR: chuẩn VietQR (EMVCo, Napas 247), có số tiền và nội dung, tạo ngay trên máy, không gọi dịch vụ ngoài.
- **(Q11) Nội dung chuyển khoản:** `GOPKEO <mã kèo> <TÊN NGƯỜI TRẢ>`, IN HOA không dấu, tối đa
  25 ký tự, chỉ A–Z, 0–9, khoảng trắng. Mã kèo = chữ cái đầu của tối đa 3 từ đầu tên kèo ("Vũng Tàu 2N1Đ"
  → "VT2"). Tên người trả cắt bớt nếu quá dài. Ví dụ "GOPKEO VT2 KHOA".
- Người được nợ chưa nhập tài khoản: thẻ ở S10 của người nợ hiện "Hùng chưa nhập tài khoản nên chưa có mã để quét. Nhắc
  Hùng nhập, rồi quay lại đây.", nút chính "Nhắc Hùng nhập tài khoản" và **không** có QR; nút "Mình đã chuyển" vẫn dùng được (chuyển tay/tiền mặt).

### R12. Chống chiếm tài khoản nhận tiền (US-23, P0 bảo mật)
Vì ai cũng chọn được tên người khác (Q5), kẻ xấu có thể chọn tên Hùng rồi thay số TK của Hùng bằng số của mình.
1. **Máy mới phải đợi 24 giờ:** thiết bị được gắn vào một tên **có sẵn** (chạm tên ở "Bạn là ai?", kể cả sau khi
   xác nhận "Đây là bạn trên máy mới?") trong 24 giờ gần nhất thì **không** lưu hay xóa được tài khoản nhận tiền.
   Câu báo: "Máy mới cần đợi 24 giờ mới được đổi tài khoản nhận tiền. Bạn dùng máy cũ, hoặc quay lại sau {giờ}."
   (`{giờ}` = lúc hết hạn chờ, dạng "21:05 24/11".)
   Chỉ máy **tạo ra** tên đó (tạo kèo, hoặc gõ tên mới ở "Chưa thấy tên mình?") được đổi ngay. Lý do rộng hơn
   "chỉ khi xác nhận máy mới": nếu chủ tên bấm "Không phải bạn?" (bỏ gắn) thì tên không còn máy nào, máy lạ chọn vào sẽ không
   bị hỏi xác nhận; quy tắc này chặn cả ca đó. **Máy gốc** (`members.created_by_device_id`: máy đã tạo ra tên, chỉ
   tính **tên đầu tiên** máy đó tạo trong kèo) bấm "Không phải bạn?" rồi chọn lại đúng tên đó thì không phải đợi (AC-23.8). Tên thứ
   hai trở đi (gõ sai rồi gõ lại, gõ hộ người khác) nhập tài khoản được ngay lúc vừa tạo, nhưng đã "Không phải bạn?" rồi chọn lại
   thì phải đợi 24 giờ (AC-23.9). Chấp nhận: người dùng chung máy gốc chọn lại tên đầu tiên thì sửa được tài khoản ngay. Máy khác đang giữ một tên đã nhập tài khoản được hỏi
   xác nhận trước khi "Không phải bạn?" (AC-23.7). Tên mà máy gốc đã "Không phải bạn?" trước bản này không còn dấu vết nên vẫn đợi 24 giờ.
2. **Cảnh báo trên thẻ S10 của người nợ** (màu danger, phía trên QR), trong 48 giờ kể từ lần lưu, khi **một trong hai**:
   - (a) tài khoản được **đổi** (lưu lại khi trước đó đã từng có tài khoản, kể cả xóa rồi nhập lại):
     "Hùng vừa đổi tài khoản nhận tiền lúc 21:05 23/11, hãy hỏi lại Hùng trong Zalo trước khi chuyển."
   - (b) tài khoản được lưu từ một máy **gắn vào tên có sẵn** (`claimed`), **kể cả lần nhập đầu** (ví dụ kẻ xấu chọn
     tên người chưa nhập tài khoản, đợi hết 24 giờ rồi nhập số của mình):
     "Tài khoản nhận tiền của Hùng vừa được nhập từ một máy mới lúc 21:05 23/11, hãy hỏi lại Hùng trong Zalo trước khi chuyển."
   Cả hai cùng đúng thì hiện câu (a). Lần nhập đầu từ máy đã tạo ra tên đó: không cảnh báo.
3. **Công khai:** mỗi lần lưu/xóa tài khoản ghi hoạt động mà ai cũng thấy: "Hùng vừa lưu tài khoản nhận tiền
   (MB Bank)", "Hùng vừa xóa tài khoản nhận tiền". Không bao giờ có số TK trong hoạt động.
4. Người tạo kèo **không** sửa hay xóa được tài khoản của người khác (R9), nên câu báo không nhắc tới người tạo.
5. **Xóa tên (US-37) không được thành đường vòng:** xóa "Linh" rồi lập "Linh" giả là có ngay một tên không bị chờ. Nên máy mới nhận tên người
   tạo phải đợi 24 giờ mới xóa được tên người khác, và tên đang có tài khoản nhận tiền thì chính người đó phải xóa tài khoản trước. Tên từng bị xóa rồi có lại (gõ lại, hoặc đổi tên khác thành
   tên đó) thì thẻ S10 cảnh báo 48 giờ kể từ lần lưu tài khoản hoặc lần dùng lại tên: "Tên Linh từng bị xóa rồi thêm lại vào kèo, hãy hỏi lại
   Linh trong Zalo trước khi chuyển."

### R9. Quyền (Q3)
| Việc | Ai làm được |
|---|---|
| Xem kèo, vote, chi tiêu, số dư, tiến độ | Ai có link |
| Vote | Người đã chọn tên, khi kèo chưa chốt |
| Sửa kèo, chốt, mở lại để chọn ngày | Người tạo kèo (thành viên số 1, trên mọi máy đã chọn tên này) |
| Thêm khoản chi | Người đã chọn tên, khi kèo đã chốt hoặc đã có khoản chi (R2) |
| Thêm / sửa / xóa ghi chú và link album ảnh (R17) | Người đã chọn tên |
| Thêm / sửa / tích xong / xóa mục lịch trình (R18) | Người đã chọn tên |
| Sửa tên | Chính người đó, ở máy đã tạo tên |
| Xóa tên khỏi kèo (trừ tên người tạo) | Người tạo kèo (máy mới chưa đủ 24 giờ thì chưa được, R12), hoặc máy đã tạo ra tên đó |
| Sửa / xóa khoản chi | Người ghi khoản đó, người trả khoản đó, hoặc người tạo kèo |
| Nhập / xóa tài khoản nhận tiền | Chính người đó, trừ máy mới chưa đủ 24 giờ (R12) |
| Xem số TK | Người đã chọn tên **[Q4]** |
| Đánh dấu "đã chuyển", hoàn tác | Người nợ trên dòng đó (hoàn tác: người đã đánh dấu) |
| Đánh dấu "đã nhận" **[Q13]** | Người được nợ trên dòng đó (hoàn tác: người đã đánh dấu) |
| "Chưa nhận được" (hủy lần đánh dấu `sent`) | Người được nợ trên dòng đó |
| Xem trước / copy tin nhắc | Người được nợ (tin đòi tiền), ai trong kèo (tin nhắc vote) |
Mọi thay đổi chi tiêu và tiền ghi vào **hoạt động** của kèo (ai, lúc nào, trước/sau), ai cũng xem được. Danh sách gom theo ngày, mở
sẵn 5 dòng mới nhất.

### R10. Thông báo trong trang (không gửi ra ngoài)
- Toast hiện ngay dưới phần tiêu đề (AC-02.7). Toast sau khi lưu: "Đã lưu lựa chọn của Tuấn!" (chỉ phiếu đầu ngay sau khi chọn tên; vote thường chỉ hiện "Đang lưu…" cạnh
  dòng tên), "Đã lưu khoản Bia. App đã tính lại phần mỗi người." Báo "Chốt kèo rồi!" nằm trong trang,
  phía trên thẻ ghim, để không che ngày vừa chốt.
- Banner thay đổi (P11): khi có khoản chi được **thêm, sửa hoặc xóa bởi người khác** làm thay đổi phần của tôi
  (phần tôi phải trả, hoặc số tôi được nhận vì tôi là người trả) kể từ lần tôi bấm "Đã hiểu" gần nhất. Gồm: ai làm,
  lúc nào, khoản nào, phần của tôi trước/sau, đã chuyển bao nhiêu, được hoàn/còn phải trả, thay đổi với người khác (chỉ
  tính khoản **sửa/xóa**, khoản mới thêm không tính).
  Trước đó không nợ thì chỉ ghi "Bạn cần trả {x}", không ghi "trước … 0 ₫". Nhiều thay đổi thì liệt kê từng dòng, mới nhất trên cùng. Khoản mới: "Linh vừa thêm khoản Cà phê 140.000 ₫ (20:05):
  phần của bạn 20.000 ₫." Khoản do chính tôi thêm/sửa không vào banner của tôi.
- **Chấm đỏ** (chỉ trên tab **khác** tab đang mở, E3):
  - Kèo: kèo chưa chốt, tôi đã chọn tên và chưa vote.
  - Chi tiêu: có banner thay đổi chưa đọc.
  - Trả tiền: tôi còn dòng phải chuyển; **hoặc (Q9)** tôi được nợ mà chưa nhập tài khoản.

### R11. Tin soạn sẵn
`{kèo}` = tên kèo, `{link}` = link kèo (tin đòi tiền mở thẳng tab Trả tiền), `{tôi}` = tên người gửi.
Màn tiền không dùng "nè/nha".
| Tin | Mẫu |
|---|---|
| Mời (S2) · vui vẻ (mặc định) | {tôi} rủ đi {kèo} nè! Chạm link chọn ngày bạn đi được, không cần đăng ký: {link} |
| Mời (S2) · lịch sự | {tôi} mời cả nhóm chọn ngày cho kèo {kèo}. Mở link để chọn, không cần đăng ký: {link} |
| Mời (S2) · ngắn gọn | Kèo {kèo}, chọn ngày bạn đi được tại đây: {link} |
| Nhắc vote (S3) | Còn {A, B} chưa chọn ngày cho kèo {kèo} nè! Chạm link chọn ngày bạn đi được, 1 phút thôi: {link} |
| Đòi tiền · cả nhóm · nhẹ nhàng (P20) | Nhắc nhẹ kèo {kèo}: {A} còn {x}, {B} còn {y}, chuyển cho {tôi} giúp mình nhé. Mở link để quét mã QR, số tiền đã điền sẵn: {link} |
| Đòi tiền · cả nhóm · ngắn gọn | Kèo {kèo}, còn chờ chuyển cho {tôi}: {A} {x}, {B} {y}. Mã QR có sẵn số tiền: {link} |
| Đòi tiền · riêng · nhẹ nhàng (P21) | {A} ơi, kèo {kèo} bạn còn {x} chuyển cho {tôi} giúp mình nhé. Mở link để quét mã QR: {link} |
| Đòi tiền · riêng · ngắn gọn | {A}: kèo {kèo}, bạn còn {x} chuyển cho {tôi}. Mã QR có sẵn số tiền: {link} |
| Nhắc nhập tài khoản (S10) | {A} ơi, kèo {kèo} mình cần chuyển cho bạn {x}. Bạn nhập tài khoản nhận tiền ở đây để mình quét mã QR nhé: {link} |
| Hoàn lại (người nhận thừa nhắc người phải hoàn) | Dùng mẫu đòi tiền, thay "chuyển cho" bằng "hoàn lại cho" |
Tên kèo đã bắt đầu bằng "Đi " thì sau "rủ đi" bỏ chữ đó: "Tính rủ đi Đà Lạt nè!", không phải "rủ đi Đi Đà Lạt" (tin mời, tiêu đề và ảnh
xem trước link; v1.5.1).
Tin sửa được trước khi copy; sửa không lưu lại. Tin mời (S2) luôn được gửi kèm link kèo (AC-02.5). Copy xong: "Đã copy. Mở Zalo và dán vào nhóm."
Nút chính ở S2: "Gửi vào Zalo" nếu máy có chia sẻ của hệ điều hành (Web Share); không có thì "Copy tin mời gửi Zalo".

### R13. Tạo kèo mới với nhóm này (v1.1, slice 08, US-26)
- S6 (kèo đã chốt), máy đã chọn tên: link "Tạo kèo mới với nhóm này" → `/tao?tu=<slug>`.
- `/tao?tu=<slug>`: chỉ khi máy này là thành viên kèo cũ thì ô "Tên của bạn" điền sẵn tên của mình ở kèo cũ và hiện
  "Rủ lại nhóm cũ" với một chip cho mỗi người còn lại, chọn sẵn tất cả, bỏ chọn ai không đi. Không phải thành viên
  thì bỏ qua `tu`, không báo gì, không lộ tên.
- **Người được chọn có tên sẵn trong kèo mới (v1.5)**, nên chia tiền và phân việc được ngay. Chỉ chép **tên**: không máy nào được gắn vào tên
  (`created_by_device_id` null, không có `member_devices`), không chép số tài khoản. Bạn bè mở link rồi chạm tên mình; như mọi tên có sẵn, máy đó
  đợi 24 giờ mới nhập được tài khoản nhận tiền (R12). Người có sẵn từ đầu không mang nhãn "mới"; khi có máy nhận tên lần đầu thì hoạt động ghi "Linh vào kèo".
- `/tao` không có `tu`: ô "Tên của bạn" điền sẵn tên gần nhất máy này đã dùng, kèm "Sửa nếu không phải bạn" (v1.5).
- Bất kỳ kèo nào: máy chưa chọn tên ở kèo đó mà đã từng chọn tên ở kèo khác → ô "Tên của bạn" trong hộp "Bạn là ai?"
  điền sẵn tên gần nhất máy đó đã dùng (sửa được). Chỉ là gợi ý của chính máy đó.

### R14. Ảnh tổng kết kèo (v1.1, slice 09, US-27; hai kiểu từ v1.2)
- Đầu sheet có 2 chip: **"Chốt sổ"** (mặc định, gửi trong nhóm) và **"Kỷ niệm"** (đăng công khai). Đổi chip là vẽ lại; đang vẽ
  thì khóa nút lưu/gửi để không gửi nhầm kiểu.
- S8 (đã có khoản chi): nút "Ảnh tổng kết" mở sheet có ảnh PNG dọc (rộng 1440 px, tối thiểu 3:4, Nunito) vẽ bằng
  `<canvas>` ngay trên máy, hiện bằng `<img>` (chạm giữ để lưu trong Zalo) và nút "Lưu ảnh" (tải `gopkeo-tong-ket.png` / `gopkeo-ky-niem.png`).
- Nội dung "Chốt sổ": tên kèo; "Đã chốt: {ngày} · {chỗ}" nếu đã chốt; "Tổng chi: x ₫ · n khoản"; "Trung bình ~y ₫/người" (tổng chi ÷
  số người, làm tròn tới đồng, chỉ để đọc); khi có ít nhất 1 khoản được phân loại (R16): thanh tỷ lệ và chú thích
  "Ăn uống 45%", khoản chưa phân loại gộp vào "Khác"; mỗi người một dòng
  "Đã chi a ₫" và "Nhận b ₫" / "Trả b ₫" / "Không cần trả"; "Đã trả x/y lần chuyển" (không ai nợ ai: "Không ai phải chuyển cho ai"); "Lập lúc HH:MM d/M · Góp Kèo" (giờ
  bấm vẽ ảnh).
- **Không** có số tài khoản, tên chủ tài khoản, link kèo hay slug (ảnh bị chuyển tiếp ra ngoài nhóm). Tên dài cắt "…".
- Nội dung "Kỷ niệm": "TỔNG KẾT CHUYẾN ĐI", tên kèo (tối đa 2 dòng), "{ngày} · {chỗ}" nếu đã chốt, "7 người bạn", tổng chi cả
  nhóm, trung bình mỗi người, biểu đồ thanh từng phân loại (số tiền · %), chưa phân loại khoản nào thì ghi "n khoản chi"; "Lập
  bằng Góp Kèo". **Tuyệt đối không** có tên thành viên, ai nợ ai, số tiền từng người, tiến độ trả, số tài khoản, link hay slug.
  Số tiền, số TK, số điện thoại hay link tự gõ vào tên kèo, tên chỗ bị che "…" như R15.

### R15. Thẻ xem trước link và "Gửi ảnh" (v1.1, US-28)
- Dán link kèo vào Zalo/Messenger: ảnh 1200×630 có "Góp Kèo", "{người rủ} rủ đi", tên kèo và trạng thái chung: "Đang chốt
  ngày & chỗ" hoặc "Đã chốt {ngày}". Ai có link cũng xem được nên ảnh và thẻ meta **không bao giờ** có số tiền, số tài
  khoản, khoản nợ, khoản chi, tên hay giá chỗ ở. Số tiền hay số TK người dùng tự gõ vào tên kèo,
  tên người cũng bị che thành "…". Chữ ngoài font (emoji) bị bỏ, không gọi dịch vụ ngoài.
- S10 (mã QR) và ảnh tổng kết: máy hỗ trợ chia sẻ tệp thì có thêm nút "Gửi ảnh"; "Lưu ảnh" và chạm giữ giữ nguyên. Người
  dùng đóng bảng chia sẻ thì không báo gì; chia sẻ lỗi thì tự lưu ảnh. **iPhone/iPad** chỉ có một nút "Lưu / Gửi ảnh" (bảng chia sẻ có
  "Lưu hình ảnh"), vì Zalo trên iOS không tải tệp được. Hai nút lưu
  và gửi nằm cùng một hàng; không có nút gửi thì nút lưu rộng hết hàng.

### R16. Phân loại khoản chi (v1.2)
- S7 có 4 chip **không bắt buộc**: Ăn uống, Chỗ ở, Đi lại, Vui chơi. Chọn tối đa một; chạm lại chip đang chọn là bỏ chọn.
  Không chọn thì lưu như trước. Phân loại không ảnh hưởng cách chia tiền hay số dư.
- S8 hiện nhãn nhỏ cạnh tên khoản khi có phân loại. Đổi phân loại thì "Lịch sử" có dòng "Phân loại: Ăn uống → Đi lại".

### R17. Ghim ghi chú và album ảnh (v1.2, US-29)
- S6 (kèo đã chốt): ghi chú (tối đa 500 ký tự, giữ xuống dòng) và nút "Album ảnh cả nhóm ({tên miền})" mở tab mới. Link chỉ
  nhận `https://`, tối đa 500 ký tự. Để trống rồi lưu là xóa.
- **Mọi người đã chọn tên** đều thêm, sửa, xóa được. Mỗi lần đổi có dòng hoạt động "Linh cập nhật ghi chú"; hoạt động không
  chép nội dung ghi chú hay link. Ai có link kèo cũng xem được.
- Hai người sửa hai ô khác nhau thì không đè nhau. Cùng sửa một ô thì lần lưu sau thắng.
- Trên ghi chú có dòng nhỏ "{Tên} ghim": người lưu ghi chú gần nhất (đổi riêng link album không tính).
- Mở lại vote thì ghi chú và link ẩn đi (không gửi xuống máy), chốt lại thì hiện lại.

### R18. Lịch trình (v1.3, US-30)
- Tab "Lịch trình" (S12), mở ra khi kèo đã chốt (R2). Gồm "Chuẩn bị" (việc cần làm trước khi đi, có ô tích xong) và
  "Ngày 1", "Ngày 2"…
- Mỗi mục: làm gì / ở đâu (1–80 ký tự, bắt buộc), giờ, ai lo (một người trong kèo), link `https://`, ghi chú (≤ 300 ký tự). Việc
  chuẩn bị không có giờ. Trong một ngày xếp theo giờ, mục chưa có giờ nằm cuối theo thứ tự thêm. Tối đa 100 mục.
- Số ngày: đã chốt thì theo ngày đã chốt và ghi "Ngày 1 · T7 21/11", viền đậm và chữ "Hôm nay" ở ngày hiện tại; mở lại để chọn ngày thì
  theo lựa chọn dài nhất, chưa ghi ngày tháng. Lịch lưu theo **thứ tự ngày** nên đổi ngày chốt không hỏng lịch; mục nằm ngoài số
  ngày đã chốt vẫn hiện, ghi "ngoài ngày đã chốt".
- **Mọi người đã chọn tên** đều thêm, sửa, xóa được; ai có link cũng xem được. Hai người cùng sửa một mục: người lưu sau được báo,
  chữ đang gõ còn nguyên, bấm lần nữa mới ghi đè. Xóa phải bấm hai lần và có dòng hoạt động "Linh xóa "Ăn sáng" khỏi lịch trình".
- **Link tham khảo (v1.4, US-34).** Đầu tab có một link `https://`, mọi người đã chọn tên đều dán, đổi, bỏ được, có dòng hoạt động "Linh
  cập nhật link lịch trình tham khảo". Dán cả câu kèm link thì chỉ lấy link. App không tự đọc nội dung link.
- **Ghi nhiều việc một lúc (v1.4, US-35).** Chọn ngày, mỗi dòng một việc, tối đa 30 việc mỗi lần, lưu được hết hoặc không lưu gì. Giờ ở đầu
  dòng được tách ra ("7:30", "7h", "7h30", "7g30", "7.30" (v1.5.1; không nhầm với "7.300", "2.50 triệu" hay ngày "20.10"), "7 giờ", "7h rưỡi", "2h chiều" → 14:00); không chắc là giờ thì để nguyên chữ; "7h - 9h Tham quan"
  lấy 07:00 và giữ cả dòng. Lỡ đóng form thì chữ còn khi mở lại, "Thôi" mới bỏ; rớt mạng bấm lại không bị thêm hai lần. Có xem trước đúng những gì sẽ lưu. Việc chuẩn bị không tách giờ.
  Giờ gõ sai ("25h", "7h99") thì dòng đó được báo ngay ở phần xem trước (v1.5); thiếu một số phút ("7h5") thì chỉ luôn cách gõ (v1.5.1).
- "Copy lịch trình gửi Zalo": chữ thuần theo từng ngày, bỏ ngày trống, kèm link.
- Thẻ ghim S6 có đếm ngược: "Còn 5 ngày" → "Ngày mai đi" → "Ngày 2/3" (chuyến một ngày: "Hôm nay") → đi xong thì ẩn.

### R19. Kèo của bạn (v1.3, US-32)
- Trang chủ liệt kê tối đa 10 kèo mà **máy này** đang gắn tên, mới vào trước, kèm "Đang chọn ngày" hoặc "Đã chốt {ngày}". Bấm "Không phải bạn?" ở
  kèo nào thì kèo đó ra khỏi danh sách. Trình duyệt trong Zalo và Safari/Chrome là hai "máy" khác nhau.

### R20. Trang quản lý (v1.6, US-38)
- `/quan-ly` chỉ dành cho chủ dự án, **chỉ xem**. Vào bằng mã quản trị (biến `ADMIN_KEY`, ít nhất 32 ký tự ngẫu nhiên), máy đó được nhớ 30 ngày.
  Sai mã hoặc chưa đặt mã → trang "Không tìm thấy kèo này". Đổi mã thì mọi máy phải nhập lại.
- Hiện: số kèo, số kèo đã chốt / có khoản chi / đã có người trả tiền, số máy tạo từ 2 kèo trở lên, kèo mới 8 tuần gần nhất, 100 kèo mới nhất kèm
  tên từng người và số máy.
- **Không bao giờ hiện:** số tiền, số tài khoản, tên khoản chi, ghi chú, link kèo.
- Kèo có tên bắt đầu bằng "Test" vẫn nằm trong danh sách (ghi "kèo thử") nhưng không tính vào các số.

## 5. Màn hình và trạng thái
Bố cục, câu chữ, màu theo prototype ([design/screens/README.md](design/screens/README.md)). Trạng thái
trống/đang tải/lỗi theo nội dung wireframe, vẽ lại theo tokens.
| Mã | Màn | Đường dẫn | Trống / tải / lỗi |
|---|---|---|---|
| — | Trang chủ | `/` | "Rủ nhóm đi chơi, xong chia tiền không cần tính tay.", 3 bước có hình (Cùng chọn · Ghi ai trả tiền gì · Quét mã trả nhau), nút "Tạo chuyến đi", "Miễn phí, không cần đăng ký." |
| S1 | Tạo kèo / sửa kèo | `/tao`, `/k/[slug]/sua` | Nút `<` về trang chủ / trang kèo; nút quay khi gửi; lỗi giữ nguyên dữ liệu đã nhập |
| S2 | Chia sẻ link | `/k/[slug]/chia-se` | Chưa ai vào: "Đã có bạn ({người tạo}) · Gửi link để mọi người vào chọn ngày nhé!" (nhiều nơi: "chọn nơi đi và ngày"; đã chốt: "xem kèo") |
| S3 | Tab Kèo, đang chọn ngày | `/k/[slug]` | Khung xương khi tải; lỗi mạng: banner + "Thử lại" |
| S4 | Bạn là ai? (bottom sheet) | trên S3, S6, S10 | Lỗi lưu: giữ sheet, báo lỗi |
| S5 | Chốt kèo | `/k/[slug]/chot` | Chưa ai vote: vẫn chốt được, mặc định lựa chọn đầu |
| S6 | Tab Kèo, đã chốt | `/k/[slug]` | Chưa có chi tiêu: "Chưa có khoản chi nào" + "Thêm khoản chi" |
| S7 | Thêm / sửa khoản chi | `/k/[slug]/chi-tieu/them`, `/k/[slug]/chi-tieu/[id]` | Lỗi: giữ dữ liệu; khoản đã bị người khác sửa: báo và tải số mới |
| S8 | Tab Chi tiêu | `/k/[slug]/chi-tieu` | Trống: như S6 |
| S9 | Tài khoản nhận tiền | `/k/[slug]/tra-tien/tai-khoan` | — |
| S10 | Tab Trả tiền, mình nợ | `/k/[slug]/tra-tien` | Không nợ ai: "Bạn không cần chuyển cho ai nữa." |
| S11 | Tab Trả tiền, mình được nợ; tin nhắc | `/k/[slug]/tra-tien`, `/k/[slug]/tra-tien/nhac` | Chưa nhập TK: thẻ mời nhập TK; mọi người đã trả: "Mọi người đã trả đủ cho bạn." |
| S12 | Tab Lịch trình | `/k/[slug]/lich-trinh` | Trống: câu gợi ý và sẵn các ngày để bấm "+ Thêm" |
Người vừa nợ vừa được nợ (ví dụ Tuấn sau khi sửa) thấy cả hai phần trên tab Trả tiền: "Bạn cần chuyển" ở trên, "Bạn được nhận" ở dưới.
Nhiều dòng phải chuyển: thẻ đầu mở, các thẻ sau thu gọn; chuyển xong thẻ này thì thẻ sau tự mở (G7).
Link không tồn tại: trang "Không tìm thấy kèo này. Kiểm tra lại link trong Zalo."

## 6. Yêu cầu phi chức năng
- **Tốc độ:** trang kèo trả về HTML đã có dữ liệu (render phía server); LCP ≤ 3 giây trên Android tầm
  trung 4G; JS phía client của trang kèo ≤ 150 KB (gzip); không tải font chặn hiển thị (font-display: swap).
- **Trình duyệt:** trình duyệt trong Zalo (Android, iOS), Chrome Android 2 năm gần nhất, Safari iOS 16+.
  Không phụ thuộc localStorage để chạy được (chỉ dùng cho tiện ích như nhớ tài khoản).
- **Màn hình:** 360–430px là chính; desktop hiển thị cột giữa 430px.
- **Tiếp cận:** chữ thân 17px, vùng chạm ≥ 44px, tương phản AA, mọi nút có nhãn đọc được.
- **Ngôn ngữ, giờ:** tiếng Việt; giờ Việt Nam (Asia/Ho_Chi_Minh).
- **Bảo mật & riêng tư:** link kèo khó đoán; số TK không lộ cho người chưa chọn tên; không log số TK;
  không gửi dữ liệu cho dịch vụ bên thứ ba (QR tạo tại máy); khóa bí mật chỉ ở server. Xem
  [02-architecture.md](02-architecture.md) §5.
- **Giới hạn chống lạm dụng:** 20 thành viên/kèo, 200 khoản chi/kèo. Tạo kèo: 20 kèo/thiết bị/24 giờ **và**
  10 kèo/IP/giờ, 50 kèo/IP/24 giờ. Thêm tên mới (`joinAsNewMember`): 30 lần/IP/giờ. Tạo thiết bị mới (cookie
  `gk_device`, ở mọi action tạo cookie: tạo kèo, chọn tên, thêm tên): 30 thiết bị/IP/giờ, 100/IP/24 giờ. IP chỉ lưu dạng hash có khóa
  (HMAC), xóa sau 7 ngày. Mức theo IP để rộng vì mạng 4G dùng chung IP cho nhiều người (CGNAT). Chi tiết ở
  [02-architecture.md](02-architecture.md) D8.

## 7. Quyết định đã chốt
Q1–Q14 chốt theo đề xuất ngày 2026-10-24 (bảng trong [STATUS.md](STATUS.md)). Bổ sung cùng ngày: R12 (chống chiếm
tài khoản), giới hạn theo IP, "Chưa nhận được" (US-21), giải thích gộp nợ (US-22). Sửa khi duyệt GATE: câu chờ 24 giờ
không nhắc người tạo; cảnh báo khi TK được lưu từ máy `claimed`; chống khoản chi giả (khóa tên chặt, banner cả khoản
mới, nhãn "mới"); giới hạn IP khi tạo thiết bị.

## 8. Chưa kiểm chứng
- Lưu ảnh QR trong trình duyệt Zalo (Android/iOS); quét ảnh QR đã lưu bằng app ngân hàng thật → Bước 18.
- Giới hạn ký tự nội dung chuyển khoản của từng ngân hàng (đề xuất 25 ký tự là mức an toàn, chưa thử).
- Deeplink mở thẳng app ngân hàng: chưa tìm được tài liệu chính thức về định dạng; để sau v1.
- Prototype chưa vẽ dòng "App đã gộp các khoản…" và sheet chi tiết (US-22), cảnh báo đổi TK (R12) và nút
  "Chưa nhận được" (US-21): vẽ theo tokens khi code.
- 8 giả định của brief (xem STATUS).
