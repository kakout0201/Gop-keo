# Checklist deploy production — Bước 19

Hiện tại https://gopkeo.vercel.app chạy với **Supabase dev**. Bước 19 tách một Supabase **production** riêng (Singapore)
để dữ liệu người dùng thật không lẫn với dữ liệu thử. Các bước đánh dấu **[Chủ dự án]** cần tài khoản/khóa nên Claude không làm.

## 1. Trước khi deploy
- [ ] Bug bash Bước 18 xong: không còn lỗi P0–P1 (docs/qa/bug-bash.md).
- [ ] `main` xanh: CI (check, integration) trên commit cuối.
- [ ] Đọc lại docs/qa/report.md §4: các mục backlog bảo mật đã chấp nhận.

## 2. Supabase production [Chủ dự án]
- [ ] Tạo project mới trên supabase.com, region **Southeast Asia (Singapore)**, mật khẩu DB mạnh, lưu vào trình quản lý mật khẩu.
- [ ] **Không** cần bật đăng nhập ẩn danh hay Auth (Q12, kiến trúc D1: chỉ service role ở server).
- [ ] Ở máy, thư mục `D:\vibecode\Gop-keo` (nhánh `main` mới nhất):
  ```powershell
  npx supabase link --project-ref <ref-prod>
  ```
  ```powershell
  npx supabase db push
  ```
  Kiểm: `npx supabase migration list` có đủ migration, cột Remote khớp Local.
- [ ] Settings → API: lấy **Project URL** và khóa **service_role** (secret). Không gửi khóa qua chat, không dán vào file trong repo.
- [ ] Sau khi xong, link lại về dev nếu còn dùng dev: `npx supabase link --project-ref <ref-dev>`.

## 3. Vercel [Chủ dự án]
- [ ] Project → Settings → Environment Variables, môi trường **Production**:
  | Biến | Giá trị |
  |---|---|
  | `SUPABASE_URL` | Project URL của Supabase prod |
  | `SUPABASE_SERVICE_ROLE_KEY` | khóa service_role của prod (đánh dấu Sensitive) |
  | `IP_HASH_SECRET` | chuỗi ngẫu nhiên mới ≥ 32 ký tự (khác dev) |
  | `ADMIN_KEY` | (tùy chọn) mã mở trang `/quan-ly`, chuỗi ngẫu nhiên ≥ 32 ký tự, chỉ đặt cho Production, đánh dấu Sensitive |
  | `APP_URL` | `https://<domain-production>` (có `https://`, không có `/` cuối) |
  Giữ biến của **Preview** trỏ về Supabase dev.
- [ ] (Tùy chọn) Domain riêng: Settings → Domains → thêm domain, trỏ DNS theo hướng dẫn của Vercel. Đổi `APP_URL` theo.
- [ ] Deployments → bản `main` mới nhất → **Redeploy** (để nhận biến mới).

## 4. Kiểm sau deploy [Claude chạy, chủ dự án báo khi xong mục 3]
- [ ] `https://<domain>/api/health` trả `{"ok":true,"version":"<commit>","db":"ok"}`.
- [ ] Smoke: `BASE_URL=https://<domain> npm run test:smoke` → 4/4 xanh (tự dọn dữ liệu nó ghi).
- [ ] Header có `Content-Security-Policy`, `Strict-Transport-Security`; cookie `gk_device` có `Secure; HttpOnly; SameSite=Lax`.
- [ ] Vercel → Logs 10 phút sau deploy: không có lỗi 5xx, không có dòng nào chứa số TK, IP, token.
- [ ] Vercel → Settings → Cron Jobs: có job `/api/health` hằng ngày.
- [ ] Trên 1 điện thoại thật: tạo kèo thử → mở link trong Zalo → xóa kèo thử khi xong.

## 5. Nếu có sự cố
- Trang lỗi sau deploy: Vercel → Deployments → bản trước → **Promote to Production** (quay lại tức thì).
- Migration lỗi: không sửa migration đã có; viết migration mới sửa tiếp, chạy thử ở local (`supabase db reset`) trước.
- Lộ khóa service_role: Supabase → Settings → API → **Roll** khóa, cập nhật Vercel, Redeploy.

**GATE Bước 19:** smoke xanh, log sạch 10 phút.
