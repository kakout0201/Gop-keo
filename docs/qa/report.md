# Báo cáo QA — Góp Kèo

## Bước 17 — QA tự động (2026-12-14, branch `chore/qa-step17`, gốc `main` 763a819)

Phạm vi: slice 00–06 (MVP đủ luồng vote → chốt → chi tiêu → trả tiền → nhận tiền / nhắc).
Bước 17 chỉ chạy được trên máy (trình duyệt giả lập điện thoại). Các mục cần **điện thoại thật / Zalo / app ngân hàng** để ở
Bước 18; xem cuối báo cáo.

### 1. Kết quả các bộ test

| Bộ | Lệnh | Kết quả |
|---|---|---|
| Lint + typecheck + format + unit | `npm run check` | xanh; unit 144/144; độ phủ `lib/domain` 100% nhánh |
| Integration (Supabase local) | `npm run test:int` | 161/161 (14 file) |
| E2E 360px + 390px (bản build production, Supabase local) | `E2E_PORT=3101 npm run test:e2e` | 28/28 |
| Smoke production | `BASE_URL=https://gopkeo.vercel.app npm run test:smoke` | 4/4 (sau merge slice 06, version 763a819) |
| CI GitHub (check, integration) | PR #10 | xanh |

E2E chạy bằng `npm run build && next start`, nên header bảo mật mới (CSP, HSTS) đã chạy cùng cả bộ E2E.

### 2. So với thiết kế (docs/design/screens/)
Chụp ở 390px và so với prototype trong quá trình làm slice:
- S6 trang kèo sau chốt, S9 tài khoản nhận tiền, S10 trả tiền (P12/P13): khớp bố cục, chữ, nút.
- S11 bạn được nhận + P20 xem trước tin nhắc: khớp. Đã sửa 1 lệch: nút "Nhắc N người chưa trả" dính đáy che câu ghi chú cuối
  danh sách → bỏ sticky, nút nằm cuối trang.
- Khác biệt có chủ ý: không có nút "Đổi vai" và màn Demo của prototype (AC-G.7, kiểm tự động ở mục 3).

### 3. Ca biên chung (`tests/e2e/qa.spec.ts`, tag `@qa`, chạy ở cả 360px và 390px)
Một kèo có thành viên tên `<img src=x onerror=alert(1)>`, đi qua 8 màn (Kèo, Chi tiêu, Thêm khoản chi, Trả tiền phía người
nợ, Trả tiền phía người được nợ, Tin nhắc, Tài khoản nhận tiền, Chia sẻ):

| Kiểm | Kết quả |
|---|---|
| XSS: tên hiện đúng chữ, không chèn `<img>`, không có hộp alert | đạt |
| AC-G.2 không cuộn ngang ở 360px | **tìm ra 2 lỗi, đã sửa**: chip "Nhắc ai" (tên dài không xuống dòng) và tin mời ở màn Chia sẻ (link dài) |
| AC-G.4 màn tiền không có "nè"/"nha" | đạt |
| AC-G.5 không hỏi đăng ký, mật khẩu, số điện thoại | đạt |
| AC-G.7 không có "Đổi vai" | đạt |

Các AC chung khác đã có test từ trước: AC-G.1 chấm đỏ (E2E vote, collect), AC-G.3 axe không lỗi serious/critical (quét trong mọi spec
slice 02b–06), AC-G.6 tự cập nhật khi quay lại tab (component `AutoRefresh`),
AC-G.8 giới hạn tạo kèo theo IP (`rate-limit.test.ts`), AC-G.9 không lưu IP gốc (security-auditor kiểm, mục 4).

### 4. Bảo mật (subagent security-auditor, theo kiến trúc §5 và 05-test-plan §5)
Không có lỗi CRITICAL/HIGH.

| Mức | Phát hiện | Xử lý |
|---|---|---|
| MEDIUM | Không có Content-Security-Policy, HSTS | **Đã sửa** (`next.config.ts`): CSP chặn script/ảnh/kết nối từ nơi khác, `object-src 'none'`, `frame-ancestors 'none'`; HSTS 2 năm. Script nội tuyến vẫn cần `'unsafe-inline'` (trang prerender một phần, không dùng nonce được) |
| LOW | Cookie `Secure` phụ thuộc `APP_URL` | **Đã sửa**: luôn Secure khi chạy trên Vercel |
| LOW | Link chia sẻ / tin nhắc tin header `x-forwarded-host` | **Đã sửa**: production ngoài Vercel dùng `APP_URL` |
| LOW | Xóa TK nhận tiền không xóa bản nhớ trong localStorage (máy dùng chung) | **Đã sửa** |
| LOW | Thiếu test IDOR `markSent` với người nhận của kèo khác | **Đã thêm test** (code vốn đã chặn) |
| LOW | Email cá nhân hiện trong commit merge trên GitHub | Chủ dự án tự bật "Keep my email addresses private" trong GitHub; lịch sử cũ giữ nguyên (sửa cần force-push `main`) |
| LOW | Máy vừa chọn tên làm được ngay "Đã nhận" / "Chưa nhận được" (chờ 24 giờ chỉ áp cho đổi TK) | **Backlog v1.1, cần chủ dự án quyết**: đúng đặc tả hiện tại (PRD R12 chỉ khóa đổi TK); mọi thao tác hiện trong Hoạt động |
| LOW | Thành viên lặp đánh dấu / hoàn tác không giới hạn | Backlog v1.1: giới hạn số lần ghi tiền mỗi giờ |
| LOW | Hàm trigger không đặt `search_path` | Backlog: không phải `security definer`, rủi ro thấp; sửa cần migration mới |

Đã kiểm và đạt: chỉ `.env.example` trong git, lịch sử git không có khóa; bundle client không có `service_role`, khóa hay URL
Supabase; Supabase client chỉ ở `lib/db/client.ts` (`server-only`); RLS bật cả 15 bảng, quyền anon/authenticated bị thu hồi;
27 hàm `app_*` đều security invoker, `search_path = public`, revoke/grant đúng, khóa advisory đầu hàm, kiểm lại điều kiện;
18 Server Action đúng thứ tự kiểm 04-contracts §1, ma trận quyền đủ 18 action; `TripView` không có token, device id, IP; số TK
chỉ của người mình cần chuyển; cookie `gk_device` HttpOnly, SameSite=Lax, DB chỉ lưu sha256; IP chỉ lưu HMAC; log chỉ có mã
lỗi; không `dangerouslySetInnerHTML`; link chỗ ở bắt buộc `https://` (Zod + CHECK trong DB).

### 5. Hiệu năng
Chưa đo bằng số. Trang kèo đọc DB một lần mỗi request (`cache()`), phần tĩnh prerender (cacheComponents). Chỉ tiêu
"thấy kèo ≤ 3 s qua 4G trong Zalo" (M-1) cần điện thoại thật → Bước 18.

### 6. Chưa kiểm chứng (cần người thật, Bước 18)
Theo 05-test-plan §6, tất cả **chưa làm**:

| # | Việc | Trạng thái |
|---|---|---|
| M-1 | Mở link trong Zalo (Android tầm trung, iPhone), thấy kèo ≤ 3 s qua 4G | chưa |
| M-2 | "Lưu ảnh QR" trong trình duyệt Zalo | chưa |
| M-3 | App ngân hàng quét ảnh QR vừa lưu → đúng số TK, tên, số tiền, nội dung | chưa (chưa thử app nào) |
| M-4 | Quét thẳng QR từ máy thứ hai | chưa |
| M-5 | Copy số tiền dán vào app ngân hàng ra "870000" | chưa |
| M-6 | Copy tin nhắc dán vào Zalo: xuống dòng, dấu, link bấm được | chưa |
| M-7 | Xóa dữ liệu trình duyệt → chọn lại tên, được hỏi xác nhận máy mới | có E2E ở trình duyệt giả lập; chưa thử máy thật |
| M-8 | Màn 360px trên Android nhỏ không tràn ngang, ₫ không xuống dòng | có E2E `@qa` ở 360px; chưa thử máy thật |
