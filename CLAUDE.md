# Góp Kèo — luật dự án

Web app giúp nhóm bạn/gia đình lên kèo đi chơi (vote ngày, địa điểm, chốt kèo)
và chia tiền sau buổi đi bằng mã VietQR. Người dùng thật: bạn bè và người thân của chủ dự án.
Stack: Next.js 16 (App Router, TypeScript strict) + Tailwind 4, Supabase, Vercel. Node 22, npm.
Máy phát triển: Windows. Repo: D:\vibecode\Gop-keo (GitHub công khai: kakout0201/Gop-keo). Nhánh chính: main.

## Vai trò của bạn (Claude Code)
Bạn vừa là người hướng dẫn quy trình, vừa là người thực thi.
Quy trình nằm ở docs/PLAYBOOK.md, trạng thái hiện tại ở docs/STATUS.md.
Khi được gọi /next: đọc STATUS, làm bước tiếp theo theo PLAYBOOK, cập nhật STATUS.

## Quyền tự quyết — làm luôn, không cần hỏi
- Tạo/sửa file trong phạm vi bước hoặc slice đang làm.
- Chạy lint, typecheck, test, dev server; sửa lỗi do chính mình gây ra.
- Cài thư viện npm cho dự án (ghi lý do vào commit message).
- Commit trên branch của slice. Gọi subagent review.
- Soạn tài liệu, prompt cho Claude Design, release notes, tin nhắn ra mắt.

## Phải dừng lại hỏi chủ dự án
Gom tất cả câu hỏi của một bước vào MỘT lần hỏi, mỗi câu kèm phương án bạn đề xuất.
- Quyết định sản phẩm: phạm vi, tính năng, chọn phương án giao diện, nội dung brief.
- Thay đổi schema DB, RLS, contracts sau khi đã được duyệt.
- Hành động không đảo ngược hoặc ra bên ngoài: git push, tạo PR, merge, deploy,
  `supabase db push`, xóa file ngoài phạm vi, tạo tài khoản, việc tốn tiền.
- Mọi thứ liên quan secret/key. KHÔNG BAO GIỜ đọc, in ra hay commit file .env*.
- Đã thử sửa cùng một lỗi 2 lần vẫn thất bại.
- Mọi bước được đánh dấu GATE hoặc USER trong PLAYBOOK.

## Định nghĩa XONG
- Đầu ra của bước có đủ như PLAYBOOK ghi; lệnh kiểm tra (nếu có) xanh.
- Báo cáo rõ cái gì CHƯA kiểm chứng được. Không nói "xong" chung chung.

## Git
- Không commit thẳng main sau khi repo đã có code (từ Bước 9). Mỗi slice một branch `slice/XX-ten-ngan`.
- Message dạng: docs: ... / feat(scope): ... / fix(scope): ... / test(scope): ... / chore: ...
- Không thêm Co-Authored-By, 'Generated with Claude Code' hay link session vào commit/PR. Repo chỉ đứng tên chủ dự án
  (`.claude/settings.json` có `attribution` để rỗng).
- Repo **công khai**: không commit tên thật, số TK, số điện thoại, ảnh chụp có dữ liệu thật. Dữ liệu mẫu dùng
  fixture trong `tests/fixtures/` (số TK giả 000011112222).

## Luật kỹ thuật
Nguồn đúng: docs/01-prd.md … docs/06-acceptance.md và docs/plans/slice-XX.md. Lệch với đặc tả → hỏi, không tự đổi.
- **Tiền:** số nguyên VND (`number`, kiểm `Number.isSafeInteger`); không float, không làm tròn ngoài `lib/domain/split.ts`.
  Hiển thị bằng `formatVnd` ("870.000 ₫", NBSP trước ₫).
- **Logic thuần** ở `lib/domain/**`: không I/O, không import `next/*`, Supabase, `server-only`. Test trước (Vitest +
  fast-check); `split`, `balances`, `transfers` phủ 100% nhánh.
- **Dữ liệu chỉ qua server** (kiến trúc D1): Supabase client service role trong `lib/db/**` có `import "server-only"`.
  Không có anon key ở client, không biến `NEXT_PUBLIC_*` chứa khóa.
- **Mọi ghi = Server Action → hàm SQL `app_<việc>`** (kiến trúc D10): Zod ở biên, thứ tự kiểm 04-contracts §1;
  hàm SQL revoke `public, anon, authenticated` + grant `service_role`, khóa `pg_advisory_xact_lock(hashtext(trip_id))`
  đầu hàm, kiểm lại điều kiện trạng thái trong hàm. Action không ném lỗi ra client, trả `ActionResult`.
- **Mỗi action mới** có dòng trong ma trận quyền (05-test-plan §3b) và test IDOR. Mọi truy vấn lọc theo `trip_id`.
- **Migration:** `npx supabase migration new <ten>` → `supabase/migrations/YYYYMMDDHHMMSS_ten.sql`. Không sửa migration
  đã có; đổi bảng/cột phải hỏi. Chạy local thoải mái; `supabase db push` luôn hỏi.
- **Không log** token, IP, số TK, nội dung tin nhắn. Không `dangerouslySetInnerHTML`.
- **Giao diện:** theo prototype (docs/design/screens/) và tokens (docs/design/tokens.md); Nunito; chữ thân 17px; vùng chạm
  ≥ 44px; màn tiền S7–S11 không dùng "nè/nha"; chấm đỏ chỉ ở tab khác tab đang mở.
- **Kiểm tra trước khi commit:** `npm run check` (lint + typecheck + format + unit). Slice có DB: thêm `npm run test:int`.
  Có UI: `npm run test:e2e -- --grep @sliceXX`.
- **Production chỉ chạy `@smoke`** (`BASE_URL=<prod> npm run test:smoke`); E2E đầy đủ chạy ở máy (Supabase local) hoặc
  bản preview. Smoke có ghi dữ liệu phải tự dọn. Chi tiết: 05-test-plan §1.1.
- **Next.js 16** khác kiến thức cũ: đọc `node_modules/next/dist/docs/` khi dùng API lạ (xem AGENTS.md).

## Bài học (cập nhật sau mỗi bước/slice)
- Đặt attribution trong settings từ đầu dự án, trước commit đầu tiên.
- (Slice 00) Lệnh Supabase CLI đọc stdin khi không có terminal (`migration new` treo): luôn thêm `< /dev/null`.
- (Slice 00) `supabase status` chỉ in khóa local khi `[auth]` bật; test lấy URL/khóa local qua `tests/local-supabase.ts`,
  không ghi khóa vào file.
- (Slice 00) Luật deny `Read(./**/.env.*)` chặn cả công cụ ghi `.env.example` và grep nó: file `.env*` để chủ dự án tạo.
- (Slice 00) Next 16 + `cacheComponents`: route handler đọc DB phải `await connection()` để chạy theo request;
  `LayoutProps` cần `next typegen` trước `tsc` (script `typecheck` đã làm).
- (Slice 00) Playwright không có cờ `--base-url`: chạy vào link thật bằng `BASE_URL=<link> npm run test:smoke`.
- (Slice 00) Xóa kèo không tự xóa dây chuyền từ `members` sang expenses/payments/trip_events: test tự dọn theo thứ tự
  (`tests/integration/helpers/db.ts`).
- (Slice 00) `main` được bảo vệ: cập nhật STATUS/Bài học trên branch của slice kế tiếp, đi cùng PR đó.
- (Slice 01) Độ phủ v8 tính mỗi `?? 0` là một nhánh: dùng `!` khi chắc chắn có giá trị, gom mặc định vào một helper.
- (Slice 01) fast-check bản đang dùng không có `fc.Infer`: lấy kiểu bằng `typeof arb extends fc.Arbitrary<infer T> ? T : never`.
- (Slice 01) Kiểm ví dụ trong đặc tả bằng code (thứ trong tuần, phép chia) trước khi viết test theo nó: test plan có 2 ví dụ sai.
- (Slice 01) Chủ dự án hay dừng subagent: chỉ gọi reviewer khi cần, và đừng để slice phụ thuộc vào kết quả của nó.
- (Slice 02a) Postgres cấp EXECUTE cho PUBLIC trên mọi hàm mới: phải `revoke ... from public` chứ không chỉ anon/authenticated.
- (Slice 02a) Công cụ Write có thể biến chuỗi ` ` trong regex thành ký tự thật làm hỏng file: viết ký tự ẩn bằng
  `new RegExp("…\u2028…")` và kiểm file không chứa ký tự ẩn.
- (Slice 02a) Next 16 + cacheComponents: trang đọc cookie/params phải nằm trong `<Suspense>`; dùng `cache()` của React để
  layout và page chỉ đọc DB một lần mỗi request.
- (Slice 02a) Migration mới ở local: `npx supabase migration up < /dev/null` (start không áp migration mới khi DB đã có).
- (Slice 02b) Next 16 prerender báo lỗi khi component client gọi `new Date()` lúc render: tính ở server sau `connection()`
  trong `<Suspense>` rồi truyền xuống bằng props.
- (Slice 02b) eslint react-hooks cấm `setState` trong `useEffect` và tên hàm bắt đầu bằng `use…` ngoài hook: đồng bộ state
  theo props bằng mẫu "so props cũ trong render"; helper test đặt tên `putCookie`.
- (Slice 02b) Hai bước xác nhận danh tính phải giữ riêng: "Bạn là X này à?" không được bỏ qua "Đây là bạn trên máy mới?" (Q5, R12).
- (Trước 03) E2E "chập chờn" thực ra là giới hạn 10 kèo/giờ/IP: mọi context chung IP máy test. Mỗi máy trong E2E dùng
  `newDevice()` (IP riêng qua `x-real-ip`); axe quét sau khi chờ phần tử cụ thể, không chờ theo thời gian.
- (Slice 03) Hai session dùng chung Supabase local: `db reset` của session này xóa hàm của session kia; chạy E2E song song
  thì đổi cổng (`E2E_PORT=3101`).
- (Slice 04/05) Regex trong Playwright không tự đổi NBSP: số tiền "870.000 ₫" viết `870\.000\s₫`; chuỗi thường thì được.
- (Slice 05) Trigger `touch_updated_at` ghi đè `updated_at`: test lùi giờ phải `set local session_replication_role = replica`.
- (Slice 05) axe `definition-list`: trong `<dl>` mọi thứ (kể cả nút copy) phải nằm trong `<dt>`/`<dd>`.
- (Slice 05) Component đọc localStorage khi khởi tạo: bọc `dynamic(..., { ssr: false })` trong một component client.
- (Slice 06) `sort()` mặc định xếp chữ hoa trước chữ thường ("STALE" < "ok"): so mã kết quả bằng đếm, không bằng vị trí.
- (Sau v1.0) Next 16 giữ trang đã mở (ẩn, `display:none`) cùng state khi chuyển trang: form phải có `key` theo dữ liệu, id
  dùng `useId`; Playwright `getByLabel` thấy cả bản ẩn → khoanh vùng `main:visible`. Mỗi đoạn route có trang cần
  `loading.tsx` riêng, Suspense ở layout không phủ khi chuyển trong kèo.
- (Đợt 2) Form có `key` theo version thì mỗi lần trang tự tải lại là mất số đang gõ: để `key` theo id, nạp số mới khi version
  tăng. Zod mặc định báo lỗi tiếng Anh: mọi `min/max/int` hiện ra ô nhập phải kèm câu tiếng Việt.
- (Đợt 2) Chạm trước khi JS tải xong thì mất cú chạm: nút chính của trang mở từ link phải `disabled` tới khi hydrate.
- (Đợt 2) next/og gặp chữ thiếu trong font sẽ gọi Google Fonts/CDN emoji kèm chữ đó: lọc chữ trước (`lib/view/og-text.ts`).
  `document.fonts.load()` bị từ chối nếu máy không có Arial (font dự phòng của next/font): dùng `allSettled`.
- (UX trước ra mắt) Next 16 chạy cleanup của effect khi ẩn trang: state chỉ đúng cho một lần xem (màn "đã copy") thì xóa trong
  cleanup, không cần bắt từng nút rời trang (state có sẵn lúc vào trang thì trong cleanup so `window.location.pathname`: Strict Mode ở `next dev` chạy cleanup ngay; so `usePathname()` lúc render thì trang ẩn render trễ, bấm Back nhanh vẫn sai). `create or replace function` cùng chữ ký giữ nguyên quyền EXECUTE.
- (v1.2) Ô người dùng không sửa phải do hàm SQL giữ (cờ `p_set_*`, đọc sau khi khóa); action đọc trước rồi gửi lại là đè mất
  dữ liệu người khác vừa lưu. Thêm tham số cho hàm SQL: `drop` bản cũ, tham số mới có mặc định, revoke/grant lại.
- (v1.2) Trang làm xong việc rồi thì `redirect` (như S5): rời đi bằng `router.replace`, vì Back về trang đó Next nhớ lần chuyển
  hướng và lần sau không vào được nữa.
- (v1.2) Kiểm tràn ngang trong E2E: so `scrollWidth` với `page.viewportSize().width`, không với `innerWidth` (trang bị đẩy rộng thì
  `innerWidth` to theo, luôn đúng). Tràn ngang còn làm cú bấm lệch chỗ, Playwright báo "intercepts pointer events".
- (v1.2) `body` đã có `overflow-wrap: anywhere`: không thêm `break-words` (ghi đè, gây tràn lại); nhãn ngắn cạnh số tiền lớn thì
  thêm `whitespace-nowrap`.
- (v1.2) Chữ người dùng gõ mà đưa ra ảnh/thẻ công khai phải qua `maskMoney` (tiền, số TK, SĐT, link).
- (v1.3) iPhone trong Zalo không tải được tệp (`<a download>`, blob, data URL → "Không tìm thấy ứng dụng"): trên iOS chỉ dùng bảng chia sẻ.
- (v1.3) `disabled={pending}` không chặn được chạm đúp (hai cú chạm trước lần render kế): form tạo mới phải có thêm `useRef` bận.
- (v1.3) Ô tiền không được tự bỏ ký tự lạ ("2800k" → 2.800 ₫): đọc bằng `parseVndText`, không hiểu thì báo lỗi.
- (v1.3) `router.refresh()` lúc mất mạng làm Next tải lại cả trang (mất form): chỉ gọi khi server vừa trả lời
  (`navigator.onLine` vẫn `true` khi có sóng mà không ra mạng).
- (v1.3) `localeCompare` xếp "~" trước chữ số: khóa "nằm cuối" của giờ dùng "99".
- (v1.3) Tính năng đổi danh tính (sửa tên, nhận tên) phải soi lại với R12: máy lạ giải phóng được tên người khác là lập được tên giả.
- (v1.4) Số tiền "còn lại" của một người không được bù trừ dòng phải trả với dòng được hoàn: đó là hai lần chuyển với hai người
  (`leftTexts`). Bù trừ là ghi "đã xong" trong khi họ vẫn phải chuyển.
- (v1.4) Ẩn một màn theo giai đoạn thì soát mọi thứ chỉ có ở màn đó (hoạt động R12, banner và chấm đỏ, toast): phải có chỗ khác để thấy.
- (v1.4) Hàm SQL trả mã lỗi mới: deploy code trước rồi mới `db push`, vì code cũ không có câu báo cho mã đó.
- (v1.5) Form sửa phải có `key` theo **toàn bộ nội dung** đang sửa (`JSON.stringify(edit)`), không chỉ id: đổi tên thì id giữ nguyên, form
  ẩn giữ tên cũ và lần lưu sau ghi đè tên mới.
- (v1.5) Thêm thành viên không qua `app_join_as_new_member` thì vẫn phải có hoạt động khi máy đầu tiên nhận tên: không có là nhận nhầm tên
  người khác mà cả nhóm không thấy (R12).
- (v1.5) Dữ liệu cũ thiếu cột mới (chỗ ở chưa rõ nơi): không chọn sẵn thay người dùng, để trống cho họ chọn.
- (v1.5) Form nạp dữ liệu của **người đang xem** phải có `key={memberId}`: đổi tên trên cùng máy rồi bấm Back, Next trả lại form cũ kèm số tài
  khoản của người trước.
- (v1.5) Test chờ chữ có thể khớp sớm (`/^Bạn là /` khớp cả "Bạn là ai?"), hoặc tải lại trang trước khi server lưu: xanh khi chạy lẻ, đỏ khi
  chạy cả bộ. Chờ đúng kết quả đã lưu (`voteAndSave`), không chạy lại cho qua.
- (v1.5.1) Máy còn dưới 1 GB RAM trống thì E2E đỏ vì hết giờ chờ: chạy `--workers=2`, và chạy lại riêng file đỏ trước khi sửa code.
- (v1.5.1) Bảng mở bằng state ở trang mà dữ liệu có thể đổi từ trang khác (đã chọn tên ở tab khác): điều kiện mở phải kèm dữ liệu
  (`open={picking && !me}`), hoặc đóng trong cleanup.
- (v1.5.1) Không chạy `test:int` và E2E cùng lúc: test IDOR đếm toàn bảng `devices`, `rate_limit_hits` trên cùng DB local nên đỏ oan.
- (v1.5.1) `router.refresh()` trong transition giữ `pending` bật tới khi tải lại xong: nút "Thôi" chỉ khóa theo ref bận (chờ server), không theo `pending`.
- (v1.5.1) Xóa được thành viên thì mọi form đang mở phải tự bỏ id đã mất (`ExpenseForm`): id cũ gửi lên là bị từ chối mãi.

## Cộng tác với Antigravity
- File bàn giao chung: `docs/HANDOFF.md` (đọc khi bắt đầu phiên làm việc sửa lỗi/nâng cấp cùng Antigravity).
- Phân vai: **Claude Code** = Builder (code, migration, test trên branch riêng, chạy `npm run check` + `test:int`/`test:e2e`); **Antigravity** = QA Browser Tester, Reviewer và duy trì `graphify-out/`.
- Không sửa cùng working tree với Antigravity cùng lúc; mọi kết quả xong/bị chặn ghi ngắn gọn vào bảng **Handoff Log** cuối `docs/HANDOFF.md` để Antigravity test lại.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
