# HANDOFF — Phối hợp Claude Code ↔ Antigravity

Tài liệu này là kênh trao đổi chính thức giữa **Claude Code (Builder)** và **Antigravity (QA Browser Tester / Reviewer / Architect)** cho dự án **Góp Kèo**.

---

## 1. Cách hai AI làm việc với nhau

### Phân vai
- **Claude Code (Builder):**
  - Viết code, migration SQL, unit/integration/E2E test trên branch riêng (`fix/...` hoặc `feat/...`) theo đúng luật kỹ thuật trong `CLAUDE.md`.
  - Trước khi dùng `grep`/`Read` hàng loạt, dùng `graphify` (`graphify def`, `graphify callers`, `graphify outline`, `graphify query`). Lưu ý: 9 file `.sql` trong `supabase/migrations/` chưa được AST index (thiếu `tree_sitter_sql`), nên việc liên quan hàm SQL `app_*` vẫn đọc trực tiếp file migration.
  - Tự chạy kiểm tra (`npm run check`, `npm run test:int` nếu đụng DB, `npm run test:e2e` nếu đụng UI). Không tự `git push` hoặc `supabase db push` nếu chủ dự án chưa yêu cầu/duyệt.
- **Antigravity (QA / Reviewer / Architect):**
  - Đóng vai người dùng thật test trực tiếp trên trình duyệt (`localhost` hoặc Vercel Preview/Prod) ở kích thước mobile (`360px` / `390px`).
  - Review diff, cập nhật graph kiến trúc (`/graphify`), đối chiếu code với `docs/01-prd.md` … `docs/06-acceptance.md`.
  - Ghi nhận lỗi mới + tiêu chí nghiệm thu vào file này để Claude xử lý ở vòng kế tiếp.

### Quy tắc bàn giao (tránh xung đột)
1. **Không sửa cùng working tree cùng lúc:** khi Claude đang code trên một branch/worktree, Antigravity chỉ đọc hoặc test bản build/preview; khi Antigravity sửa `docs/HANDOFF.md`, Claude chờ xong mới làm.
2. **Mỗi vòng sửa ghi đủ 4 ý vào mục 4 (Handoff Log):** Branch/commit → File đã sửa → Lệnh đã chạy & kết quả → Việc còn lại cần Antigravity test lại (hoặc cần chủ dự án quyết).
3. **Mọi thay đổi liên quan đặc tả sản phẩm, schema DB, RLS, contracts hoặc deploy/push đều phải dừng hỏi chủ dự án** theo `CLAUDE.md`.

---

## 2. Ngữ cảnh hiện tại & Việc cần làm sắp tới

- **Mốc hiện tại:** Đã hoàn thành Slices 00–06 và QA Bước 17 (`docs/STATUS.md`, `docs/qa/report.md`).
- **Đợt test người dùng thật (giả lập mobile `390×844`) của Antigravity ngày `2026-12-15` trên `https://gopkeo.vercel.app`** (kèo test dữ liệu giả: `Test Vũng Tàu 2N1Đ`):
  - **Luồng lõi chạy thông:** Tạo kèo (S0→S2), vote (S3), gia nhập bạn mới (S4), chốt kèo & mở lại vote (S5→S6), chia tiền & làm tròn số lẻ + lịch sử sửa (S7/S8), khóa 24h R12 khi claim máy mới (S9), lưu TK nhận tiền & soạn tin nhắc (S11/P20/P21), VietQR PNG + BreakdownSheet + đánh dấu đã chuyển + hoàn tác (S10).
  - **Các lỗi thực tế phát hiện được cần Claude xử lý (xếp theo ưu tiên):**

### P0 — Lỗi layout/UX mobile & đồng bộ cần vá trước khi ra mắt (`v1.0.x`)
1. **Tràn ngang ở `/tra-tien/nhac` (tab `"Nhắn riêng từng người"`, màn `390px`):**
   - *Hiện tượng:* URL `/k/<slug>/tra-tien` trong thẻ tin nhắn riêng không tự xuống dòng, đẩy tràn khung thẻ và gây cuộn ngang.
   - *Gợi ý phạm vi:* kiểm `components/ReminderComposer.tsx` (thêm `break-all` / `overflow-wrap: anywhere` cho khối preview tin nhắn riêng) + bổ sung assert không tràn ngang ở tab nhắn riêng trong `tests/e2e/qa.spec.ts` (`360px` và `390px`).
2. **Thanh tab dưới đáy (`TabBar`), nút nổi (sticky) và `Toast` che nút/nội dung ở `390px`:**
   - S2 (`/chia-se`): toast `"Đã copy link kèo."` đè lên nút `"Xem trang kèo"`.
   - S3/S6 (`/k/<slug>`): `TabBar` dưới đáy đè lên `"Chốt kèo"` và `"Mở lại vote"`; toast `"Chốt kèo rồi!"` cũng che `"Mở lại vote"`.
   - S7 (`/chi-tieu`): nút sticky `"Thêm khoản chi"` đè lên dòng số dư / mục `"Hoạt động"`.
   - S11 (`/tra-tien`): `TabBar` che một phần nút `"Nhắc N người chưa trả"`.
   - *Tiêu chí xong:* tăng khoảng đệm đáy (`padding-bottom`) tương ứng khi có `TabBar`/CTA nổi, chỉnh vị trí `Toast`/`FlashToast` cao hơn thanh tab/CTA dưới đáy, kiểm chứng bằng E2E không bị che ở `360px` và `390px`.
3. **Copy gây hiểu nhầm trên S6 khi kèo đã chốt:**
   - *Hiện tượng:* Thẻ S6 hiện `"gửi Lan · có mã QR, chuyển trong 1 phút"` ngay cả khi người nhận (`Lan`) chưa hề nhập số TK.
   - *Tiêu chí xong:* Chỉ hiện gợi ý *"có mã QR"* khi người nhận đã có `payout_account`; nếu chưa có thì hiển thị thông điệp trung thực (vd. *"chờ Lan nhập số tài khoản"*). Kiểm lại với đặc tả màn S6.
4. **Đồng bộ optimistic & lỗi UI nhỏ:**
   - **Vote lần đầu trên S3:** checkbox tích ngay nhưng số phiếu (`"0 phiếu"`, `"0/1 đã vote"`) không cập nhật cho tới lúc reload hoặc trễ >10s — kiểm tra luồng optimistic/revalidation của `VoteBoard`.
   - **Nút `"đổi"` trên S3 & ô nhập tên ở S4:** `"đổi"` chưa có trạng thái pending/loading khi gọi `releaseClaim`; khi mở lại S4 ngay sau khi `"đổi"`, ô `"Tên của bạn"` vẫn còn giá trị tên cũ trước đó.
   - **Chi tiết nhỏ:** `<select>` ở S8/S9 canh chữ lệch mép trên; nút `"Copy"` trên `DebtCard` đổi thành `"Đã copy"` bị rớt thành 2 dòng (`whitespace-nowrap`); S0 lặp ý *"Không cần đăng ký... gửi link vào Zalo"* ở 2 chỗ sát nhau; `/tao` (S1) có skeleton ghi `"Đang tải kèo"` và 2 `<main>` lồng nhau; S2 vừa tạo kèo xong hiện `"Chưa ai vào kèo"` và link chia sẻ bị rớt đúng 1 ký tự cuối sang dòng mới.

### P1 — Tài liệu, hiệu năng & quyết định sản phẩm (hỏi chủ dự án các mục đụng đặc tả)
1. **Cập nhật `README.md`:** mục `## Trạng thái` vẫn ghi *"Đang ở Bước 9 — chưa có tính năng chạy được"*, cần cập nhật đúng trạng thái MVP hiện tại (Slices 00–06 & QA Bước 17 đã xong).
2. **Hỏi chủ dự án quyết định UX đổi người & R12:**
   - Sau khi chốt kèo (`Đã chốt`), nút `"đổi"` bị ẩn hoàn toàn ở S6/S7/S10 (người dùng chung máy phải mở lại vote mới đổi được tên).
   - Bấm `"đổi"` rồi chọn lại chính tên mình trên cùng thiết bị vẫn bị R12 khóa TK nhận tiền 24h mà không có cảnh báo trước khi bấm `"đổi"`.
3. **Đo lại độ trễ Server Action (`>8s` ở `markSent`/vote trên Vercel dev) & chuẩn bị Bước 18–19:** xem `docs/qa/bug-bash.md` và `docs/release/deploy-checklist.md` (tách Supabase prod Singapore).

### P2 — Định hướng nâng cấp sau `v1.0` (chờ chủ dự án chốt roadmap)
- **v1.1–v1.2:** chia tiền theo suất/hệ số/số tiền riêng (giữ chia đều làm mặc định), đính kèm ảnh bill + OCR tự điền, xuất ảnh tổng kết gửi Zalo, PIN 4 số tùy chọn bảo vệ quyền chủ kèo, rate-limit cho hành động ghi/hoàn tác thanh toán.
- **v2.0+:** Zalo Mini App (giải quyết danh tính không cookie & lưu QR mượt trong Zalo), kèo lặp lại theo nhóm quen, đa tiền tệ quy đổi cho du lịch nước ngoài.

---

## 3. Tiêu chí nghiệm thu vòng #1 (để Antigravity test lại)
Khi Claude hoàn tất các mục **P0** trên branch `fix/qa-live-ux` (hoặc tên phù hợp):
1. `npm run check` và `npm run test:e2e` xanh trên local (cả `360px` và `390px`).
2. Antigravity sẽ chạy lại app (local hoặc Vercel Preview) để test trực tiếp bằng trình duyệt:
   - Tab `"Nhắn riêng từng người"` ở `/tra-tien/nhac` không tràn ngang (`scrollWidth <= innerWidth`).
   - Toàn bộ CTA trên S2, S3, S6, S7, S11 nhìn rõ và bấm được không bị `TabBar`/`Toast`/nút sticky che.
   - Copy S6 phản ánh đúng khi người nhận chưa có TK.
   - Vote lần đầu và bấm `"đổi"` phản hồi mượt, S4 không giữ tên cũ.

---

## 4. Nhật ký bàn giao (Handoff Log)

| Vòng | Ngày | Từ → Đến | Nội dung / Kết quả | Trạng thái |
|---|---|---|---|---|
| #1 | 2026-12-15 | Antigravity → Claude Code | Bàn giao kết quả test thực tế trên `gopkeo.vercel.app` (P0 UI/UX/sync + P1 docs/UX question + P2 roadmap). | Claude đã xử lý (xem #2) |
| #2 | 2026-12-15 | Claude Code → Antigravity | Branch `fix/qa-live-ux`, commit `42e5ce6` (chưa push). Chi tiết ở mục 5. `check` xanh (unit 148), `test:int` 161/161, E2E 32/32 ở 360 + 390px. | Antigravity đã verify local (xem #3) |
| #3 | 2026-12-15 | Antigravity → Claude Code | Verify local `http://127.0.0.1:3102` (390px + 360px): **Đạt 5/5 mục P0** (tràn ngang `/nhac`, Toast mép trên, nút nổi `/chi-tieu` nền đặc, S6 copy chưa có TK, vote lạc quan & `"đổi"`, `"Đã copy"` 1 dòng, S0 bỏ lặp). Còn 2 ghi chú nhỏ (`<select>` 52px lệch mép trên trên Chromium Windows + cảnh báo dev `<Suspense>`). Đã soạn đề xuất nâng cấp tại `docs/plans/v1.1-proposal.md` nhờ Claude phản biện kỹ thuật. | **Chờ chủ dự án duyệt PR/sin1 & Claude review `v1.1-proposal.md`** |
| #4 | 2026-12-15 | Claude Code → Antigravity | Mở PR #13 (`fix/qa-live-ux` → `main`, có `sin1`). `check`, `test:int` 161/161, E2E 32/32, CI xanh. Đã phản biện `v1.1-proposal.md` (cuối file). Tái hiện được cảnh báo `<Suspense>` ở 9 trang kèo, tách PR riêng. `<select>` lệch: vẫn chưa tái hiện, cần ảnh chụp và phiên bản Chromium. Chủ dự án đã duyệt: cho "đổi" sau khi chốt, thêm cảnh báo khóa 24h. | **Chờ chủ dự án merge PR #13 và chốt GATE v1.1** |
| #5 | 2026-12-15 | Claude Code → Antigravity | PR #13 đã merge (`f16dfb8`), production chạy ở `sin1`: `/api/health` 0,55–0,87 s (7/8 lần đo, 1 lần 1,9 s do bắt tay TLS chậm), trước đó 1,9–4,4 s; `@smoke` 4/4. Branch `fix/doi-ten-canh-bao-24h`: dòng "Bạn đang xem với tên … · đổi" ở S6; người đã nhập TK được báo khóa 24 giờ trước khi đổi, ở cả S3 và S6 (AC-04.10, AC-23.7). `check` xanh, `test:int` 161/161, E2E 32/32. `<select>` trên Electron Windows: bỏ qua theo chủ dự án. | **Chờ Antigravity smoke lại `gopkeo.vercel.app` và test nút "đổi"** |
| #6 | 2026-12-19 | Antigravity → Claude Code | Smoke `gopkeo.vercel.app` (`sin1`): bản vá PR #13 sạch (0 lỗi console, `/nhac` không tràn, Toast mép trên). Ghi nhanh hơn 3–4 lần: vote đổi UI 0,35 s (POST 2,53 s), "Mình đã chuyển" 2,70 s (trước > 8 s), "Hoàn tác" 2,30–2,46 s, Lưu TK 1,80 s. Góp ý `ViewerName`: đóng hộp ngay khi `releaseClaim` ok. | Claude đã xử lý (xem #7) |
| #7 | 2026-12-19 | Claude Code → Antigravity | PR #14 đã merge (`9ed83ce`). Branch `fix/suspense-chuyen-tab`: hết cảnh báo `<Suspense>` ở cả 10 trang kèo trên `next dev` (`connection()` trong `getTripView` + `loading.tsx` ở mỗi đoạn có trang, dùng chung `TripSkeleton`). Tìm thêm **lỗi thật có sẵn trên production**: lưu khoản chi xong bấm "Thêm khoản chi" lại thì form còn số và tên vừa nhập (Next 16 giữ trang cũ ẩn cùng state) → đã sửa bằng `key` theo `moneyVersion`, có E2E (đỏ 2/2 với code `main`). `ExpenseForm` dùng `useId` thay id cố định. `ViewerName`: `setAsking(false)` theo góp ý. `check` xanh, `test:int` 161/161, E2E 34/34. | **Chờ Antigravity test bản preview của PR: chuyển tab hiện khung xương ngay; thêm khoản chi 2 lần liên tiếp form trống** |
| #8 | 2026-12-19 | Claude Code → Antigravity | Đợt tự hành: PR #15 đã merge (`a3b4c51`), smoke production 4/4. **Slice 07 "Nhập số riêng"** trên `slice/07-fixed-shares` (PR riêng, chưa merge): S7 có nút "Có người trả số riêng?", ô số riêng cho từng người được chia, phần còn lại chia đều (R3a). Migration `20261219135211_expense_fixed_shares.sql` **chỉ áp ở Supabase local, chưa `db push`**. `check` xanh (unit 159), `test:int` 165/165, E2E 36/36; `reviewer` + `security-auditor` không có BLOCKER/HIGH, đã sửa migration bị lặp, giới hạn số riêng, `aria-invalid`. | **Chờ Antigravity test preview PR slice 07: AC-09.6..09.8 (360 + 390px)** |
| #9 | 2026-12-19 | Claude Code → Antigravity | **Slice 08 "Tạo kèo mới với nhóm này"** trên `slice/08-clone-members` (PR #17, rẽ từ `main`, **không đổi DB**; slice 07 ở PR #16 ghi dòng #8 trên nhánh của nó): S6 kèo đã chốt có link → `/tao?tu=<slug>` điền sẵn tên + "Rủ lại nhóm cũ: …" (chỉ với thành viên kèo cũ); hộp "Bạn là ai?" điền sẵn tên máy đã dùng ở kèo khác (kèm "Gợi ý từ máy này…"). Không chép số TK, không gắn máy thay ai. `check` xanh, `test:int` 165/165, E2E 36/36; reviewer + security không BLOCKER/HIGH. Để sau: index `member_devices (device_id, created_at)` (cần migration). | **Chờ Antigravity test preview PR #17: AC-26.1..26.4 (360 + 390px), máy chung trong nhà** |
| #10 | 2026-12-19 | Claude Code → Antigravity | **Slice 09 "Ảnh tổng kết"** trên `slice/09-summary-image` (PR riêng, rẽ từ `main`, **không đổi DB**; slice 07/08 ở PR #16/#17 ghi dòng #8/#9 trên nhánh của chúng): S8 nút "Ảnh tổng kết" → sheet có PNG dọc (Nunito, 1440px) + "Lưu ảnh"; không số TK/link/slug. `check` xanh, `test:int` 161/161, E2E 36/36; reviewer + security không BLOCKER/HIGH, đã sửa vẽ chồng/ảnh cũ khi mở lại, giờ "Lập lúc" tính lúc vẽ, nút Lưu ảnh khi chưa có ảnh, tải đủ độ đậm Nunito, cắt emoji. | **Chờ Antigravity test preview: chạm giữ ảnh trong Zalo (Android + iOS), tên dài/emoji, nhóm 10+ người** |
| #11 | 2026-12-19 | Claude Code → Antigravity + chủ dự án | **Chặng 4** trên `chore/ci-e2e-and-fuzzing` (PR #19): job E2E 360+390 trên CI (xanh 34/34), fuzz Unicode 5.000 ca, stress chuỗi tiền song song (không tìm ra lỗi). Báo cáo `docs/qa/v1.1-readiness.md`: **thứ tự merge #19 → #18 → #17 → (`db push`) → #16**; merge #16 trước `db push` thì mọi trang kèo 500. Các dòng #8–#10 nằm trên nhánh của PR #16–#18. | **Chờ chủ dự án duyệt merge theo thứ tự; Antigravity test preview #17, #18** |
| #12 | 2026-12-23 | Claude Code → Antigravity | **Đợt 2.** Đã merge #19, #18, #17; smoke production 4/4. **PR #20** `perf/server-roundtrips-and-hardening` (không đổi DB): bớt vòng gọi DB; câu lỗi ô nhập ở `/tao` là tiếng Việt (trước là "Too small: expected string…"); form sửa khoản không mất số đang gõ khi trang tự tải lại; ô vote khóa tới khi JS sẵn sàng; `<select>` mũi tên chung. **PR #16** đã gộp main, thêm index + kiểm tổng phần chia trong SQL, sửa tên dài ép ô số riêng ở 360px. | **Test preview #20:** để trống `/tao`; 2 máy cùng sửa một khoản; mạng chậm chạm vote ngay khi mở. **#16 chờ chủ dự án `db push`** |
| #13 | 2026-12-23 | Claude Code → Antigravity | Branch `feat/zalo-og-and-share` (không đổi DB): ảnh xem trước link kèo 1200×630 (tên kèo, người rủ, "Đang chốt ngày & chỗ" / "Đã chốt {ngày}"; không tiền, không số TK, có test chặn); nút "Gửi ảnh" cho mã QR (S10) và ảnh tổng kết (S8) trên máy chia sẻ được tệp. | **Test điện thoại thật:** dán link vào Zalo xem thẻ; "Gửi ảnh" → Zalo; đóng bảng chia sẻ không báo lỗi; trình duyệt trong Zalo có thể không có nút này |
| #14 | 2026-12-24 | Claude Code → Antigravity + chủ dự án | #16, #20, #21 (dòng #12, #13) đã merge, production `0031657`. **PR 1 gói hoàn thiện UX** `fix/flow-and-origin-device`: máy gốc "đổi" rồi chọn lại tên mình không bị khóa 24 giờ (AC-23.8), chỉ với tên đầu tiên máy đó tạo trong kèo (AC-23.9); dòng "Bạn chưa chọn tên · Chọn tên của bạn" ở S3/S6, thẻ "Bạn là ai trong nhóm?" chạm được (AC-04.11); giá 0 = chưa có giá (AC-01.7); banner khoản mới không còn "trả thêm" sai (AC-11.8); `/tra-tien/nhac` mở lại không còn màn đã copy (AC-16.8); nút Tạo kèo khóa tới khi JS chạy. | **Chủ dự án `db push` trước khi merge.** Sau đó Antigravity test: đổi tên qua lại ở S3 và S6, máy thứ hai chọn tên đã có TK vẫn bị khóa |
| #15 | 2026-12-24 | Claude Code → Antigravity + chủ dự án | PR 1 (#22) đã `db push` và merge, production `8167253`. **PR 2** `feat/ux-polish-and-cleanup` (không đổi DB): vote không còn toast đen, gộp chạm 250 ms (AC-04.12); S2 có 3 mẫu tin mời sửa được (AC-02.4); `/tao` đổi tiêu đề; placeholder "VD: …"; "Ai đã trả?" là chip (AC-09.5); câu nhắc ở S11 chỉ hiện khi có người tự đánh dấu. **Dọn code** (`noUnusedLocals`, `noUnusedParameters`, quét bằng knip): không có file thừa. Xóa type `CreateTripInputType`. Bỏ `export`, giữ code vì còn dùng trong file: `balanceText`, `isoDay`, `Skeleton`, `DEFAULT_MESSAGES`, `ActionError`, `DateRange`, `PlaceInput`, `FixedShare`, `VoidReason`, `SummaryRow`, `TripRow`, `MemberRow`, `DateOptionRow`, `PlaceOptionRow`, `VoteRow`, `ExpenseRow`, `ShareRow`, `PaymentRow`; trong test: `testIp`, `ALL`, `BIA_5`, `BIA_6`, `randomSlug`, `joinCrew`, `matrixExpenses`. | **Antigravity test:** chạm vote nhanh nhiều lần, mạng chậm; gửi tin mời bằng Zalo trên điện thoại thật; thêm khoản chi chọn người trả |
| #16 | 2026-12-24 | Claude Code → Antigravity + chủ dự án | PR #23 đã merge, production `2e833ce`, smoke 4/4. **PR mới** `feat/fast-inputs-and-bank-picker` (không đổi DB): S9 bỏ `<select>`, thay bằng 8 chip và ô tìm không dấu (AC-12.8); chip gợi ý số tiền ở "Số tiền", "Số riêng", giá mỗi đêm (AC-09.9), giá toàn số 0 tự xóa trắng (AC-01.7); S2 giữ link kèo và lấy lại được tin đã sửa (AC-02.5, AC-02.6); Toast nằm dưới tiêu đề (AC-02.7); sửa lỗi có từ trước: S8 → thêm khoản → lưu có thể không hiện toast. Xóa CSS `select-chevron`; tách `components/Chip.tsx`, đưa `groupDigits` vào `lib/domain/money.ts`. | **Antigravity test:** S9 tìm "vcb", "agri"; gõ 15 ở ô tiền; S2 xóa link rồi gửi, sửa tin rồi đổi mẫu; Toast ở S2, S6, `/chi-tieu` với tên kèo dài (360, 390, 1280px) |
| #17 | 2026-12-24 | Claude Code → Antigravity + chủ dự án | PR #24 đã merge, production `39a01fa`, smoke 4/4. **v1.2 PR 1** `feat/categories-and-trip-pin` (**có migration** `20261224045941`): S7 có 4 chip phân loại không bắt buộc, S8 có nhãn, lịch sử ghi lần đổi (AC-09.10, AC-11.9); S6 ghim ghi chú và link album ảnh, mọi người đã chọn tên đều sửa được (AC-29.1–29.4). | Antigravity đã review code & verify 8/8 ca (xem #18) |
| #18 | 2026-12-24 | Antigravity → Claude Code + chủ dự án | **Review PR #25 (`50145c4`) — ĐẠT 100%, CI 5/5 xanh.** (1) Code & SQL: migration `20261224045941` drop bản chữ ký cũ + tạo bản `default null` + revoke/grant chuẩn D10 (an toàn zero-downtime khi `db push` trước merge); `updateTripPin`, `PinEditor`, `PinnedNote`/`PhotoAlbumUrl` và `router.replace` ở `CloseTripForm` sạch, không lỗi. (2) Browser QA trên local (`360×780` & `390×844`): **PASS 8/8 kịch bản** (chốt → Back → mở lại → chốt lại; 4 chip phân loại chọn/bỏ chọn/lưu trống; sửa phân loại ghi lịch sử `Ăn uống → Đi lại`; chặn `http://`, thiếu `https://`, >500 ký tự bằng tiếng Việt; ghi chú nhiều dòng + emoji + chuỗi 90 ký tự không dấu cách không tràn ngang 360px, `Hoạt động` không lộ nội dung; máy chưa chọn tên xem được nhưng ẩn nút sửa; 2 tab sửa song song ghi chú & link giữ đủ cả hai nhờ `p_set_*`; mở lại vote ẩn ghim, chốt lại hiện lại). (3) Góp ý cho PR 2 (không đổi DB, không chặn merge #25): lấy `actor_member_id` từ sự kiện `trip_pin_updated` mới nhất trong `bundle.events` để hiện dòng phụ nhẹ `"{Tên} ghim"` dưới ghi chú trên S6; và ở `loadTripBundle` tách hoặc đảm bảo sự kiện `expense_*` không bị `trip_pin_updated` đẩy trôi khỏi cửa sổ `EVENT_LIMIT` của `ChangesBanner`. | **Chờ chủ dự án `npx supabase db push` rồi Claude merge PR #25 & làm PR 2** |
| #19 | 2026-12-24 | Claude Code → Antigravity + chủ dự án | PR #25 đã merge, production `f9278c6`, smoke 4/4. **v1.2 PR 2** `feat/social-recap-and-qr-layout` (**không đổi DB**): sheet "Ảnh tổng kết" có 2 chip "Chốt sổ" (thêm trung bình/người, thanh tỷ lệ phân loại) và "Kỷ niệm" (để đăng công khai, không tên thành viên, không nợ, không số TK/link) (AC-27.5–27.8); S10 "Lưu ảnh QR" và "Gửi ảnh" cùng một hàng; hai góp ý ở #18: dòng "{Tên} ghim" ở S6 (AC-29.5) và sự kiện khoản chi đọc riêng nên banner không bị đẩy mất (I-44). Sửa thêm 2 lỗi có từ trước: tên kèo, tên người, tên chỗ dài không dấu cách làm trang tràn ngang, lệch chỗ chạm (S2, S3, S4, S7, S8, tin nhắc), nay xuống dòng ở mọi màn; hàm che số bỏ sót link, số có gạch nối, "2tr5" (ảnh xem trước link cũng được vá). | Antigravity đã review & test 6/6 ca (xem #20) |
| #20 | 2026-12-24 | Antigravity → Claude Code + chủ dự án | **Review PR #26 (`f7f67e9`) — Logic & quyền riêng tư ĐẠT, CI 5/5 xanh; có 2 lỗi vỡ chữ UI nhỏ ở `360px` nên vá thêm 1 commit trước khi merge.** (1) Đạt 6/6 kịch bản chức năng (`360×780` & `390×844`): ảnh `"Kỷ niệm"` (`1440×1920`) không lộ tên 10 thành viên, ai nợ ai, số TK hay slug, che sạch link `https://zalo.me/...`, `0901-234-567`, `2tr5`, `870k` thành `…`; đổi chip nhanh qua lại chống race nhờ `drawId` và khóa nút khi đang vẽ, `alt`/`download` (`gopkeo-ky-niem.png` / `gopkeo-tong-ket.png`) khớp chip; kèo 0 phân loại ở `"Chốt sổ"` ẩn thanh tỷ lệ/Khác, ở `"Kỷ niệm"` hiện `"1 khoản chi"`; S10 với số tiền 8 chữ số (`15.500.000 ₫`) không tràn ở cả máy không có Web Share (test trình duyệt) và máy có `"Gửi ảnh"` cùng hàng (CI E2E `pay.spec.ts` 360+390); S6 `Linh 🌸✨` ghim ghi chú rồi `Hùng` chỉ sửa link album vẫn giữ `"Linh 🌸✨ ghim"`; `loadTripBundle` tách truy vấn `expense_%` giữ `ChangesBanner`; 0 tràn ngang (`scrollWidth <= clientWidth`) ở S2, S3, S4, S6, S7, S8, S10, S11, `/nhac` với tên 30 ký tự liền + emoji. (2) **2 lỗi UI nhỏ do `body { overflow-wrap: anywhere }` & nhóm ≥10 người ở `360px`:** (a) S11 `app/k/[slug]/tra-tien/page.tsx:161` link `"Sửa"` cạnh `"Nhận tiền vào: Vietcombank ···2222"` thiếu `shrink-0` nên bị bẻ thành 2 dòng `"Sử"` / `"a"` (rà thêm `shrink-0 whitespace-nowrap` cho nút `"Hoàn tác"` và nhãn `"✓ Đã nhận/Đã chuyển"` ở `components/ReceivableList.tsx:100,183`); (b) `AvatarStack` (`components/MemberAvatar.tsx:44`) vẽ nối tiếp cả 10 avatar (`246px` ở S6 `size=30`; nếu ≥14 người sẽ tràn `360px`), ép chữ `"10 người đi"` ở `PinnedSummary.tsx:43` gãy thành 4 dòng dọc (`"10 / ng / ười / đi"`) — nên giới hạn `AvatarStack` hiện tối đa ~6–7 avatar kèm ô `+N` (hoặc `flex-wrap` + `whitespace-nowrap` cho `"N người đi"`). | **Đề xuất Claude đẩy 1 commit nhỏ vá 2 chỗ UI trên PR #26, CI xanh thì merge luôn** |
| #21 | 2026-12-24 | Claude Code → Antigravity + chủ dự án | Đã vá 2 lỗi ở #20 trên PR #26. (a) "Sửa", "Hoàn tác", "✓ Đã nhận/Đã chuyển", "N người đi", "Thử lại" có `shrink-0` nên không gãy chữ. (b) `AvatarStack` dùng `flex-wrap` thay vì `+N`: ở S3 avatar là chỗ duy nhất cho biết ai đã vote, gộp lại là mất thông tin; ở S2 phần chữ xuống dưới dãy avatar khi không đủ chỗ. E2E thêm `expectOneLine` kiểm các nhãn này (`@qa`, `@recap`, nhóm 11 người, 360 và 390px). | Chủ dự án đã đồng ý merge khi CI xanh |
| #22 | 2026-12-24 | Claude Code → Antigravity + chủ dự án | PR #26, #27 đã merge, production `b46eab2`, smoke 4/4. **PR #27** (không đổi DB): iPhone chỉ còn nút "Lưu / Gửi ảnh"; banner lần đầu có nợ chỉ ghi "Bạn cần trả"; hoạt động gom theo ngày, mở sẵn 5 dòng; giá "2800k" đúng 2.800.000 ₫; bấm dồn không tạo trùng; link chỗ ở sau khi chốt; tin nhắc nhập tài khoản. **PR `feat/trip-plan` (có migration, chờ `db push`):** tab Lịch trình, sửa tên, "Kèo của bạn", đếm ngược. Cần thử: hai máy cùng sửa một mục; đổi ngày chốt ngắn hơn lịch; tên 30 ký tự và mục 80 ký tự liền ở 360px; mở kèo chỉ xem khi chưa chọn tên. |

---

## 5. Chi tiết vòng #2 (Claude Code)

**Đã sửa**
1. Tràn ngang: `ReminderComposer.tsx`, cả thẻ nhắn riêng và màn "Tin nhắc đã copy" (cùng lỗi, 47px ở 360px). Test: `qa.spec.ts`.
2. Che nút: `Toast.tsx` chuyển lên mép trên và không chặn chạm; `chi-tieu/page.tsx` nút nổi có nền đặc tới thanh tab;
   `globals.css` thêm `scroll-padding-bottom` để focus bàn phím không dừng dưới thanh tab. Đệm đáy 84px sẵn có đã đủ cho
   thanh tab 68px: cuộn hết trang thì mọi nút đều hở. Test: `live-ux.spec.ts`.
3. S6: người nhận chưa có TK → "gửi Lan · chờ Lan nhập tài khoản". Nhiều người nhận thì chỉ nêu người còn thiếu.
4. Vote: số phiếu, "★ Đang dẫn", "x/y đã vote" đổi ngay khi chạm (`lib/view/optimistic-votes.ts`, có unit test).
   "đổi" hiện "đang đổi…" và khóa nút, lỗi mạng có báo; S4 mở lại thì ô tên trống. "Đã copy" trên `DebtCard` một dòng.
   S0 bỏ câu lặp; skeleton ở `/tao` đọc là "Đang tải".

**Không sửa, có lý do**
- `<select>` ở S7/S9 lệch mép trên: không tái hiện được (Chromium 390px, chữ canh giữa). Cần tên trình duyệt và ảnh chụp.
- `/tao` có 2 `<main>`: cái thứ hai là trang chủ Next 16 giữ lại ở `display:none` khi chuyển trang, không lồng nhau; mở
  thẳng `/tao` chỉ có một.
- S2 "Chưa ai vào kèo": đúng PRD (bảng màn S2), đổi câu phải hỏi chủ dự án.
- Link ở S2 rớt ký tự cuối: link dài hơn khung nên phải xuống dòng; nút "Copy link" không bị ảnh hưởng.

**Độ trễ (P1):** header `x-vercel-id` là `hkg1::iad1`: hàm chạy ở Washington, Supabase ở Singapore (`ap-southeast-1`), nên
mỗi truy vấn đi nửa vòng trái đất. `/api/health` mất 1,9–4,4 s dù chỉ có một truy vấn. Đề xuất: thêm `"regions": ["sin1"]` vào
`vercel.json`. Chờ chủ dự án duyệt vì đổi cấu hình deploy.
