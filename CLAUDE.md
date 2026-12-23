# CLAUDE.md — Hướng dẫn cho AI khi làm việc với dự án này

> Đọc file này TRƯỚC khi sửa code. Chi tiết nằm trong `docs/`. Sau mỗi thay đổi lớn: cập nhật `docs/CHANGELOG.md` + doc liên quan.

## Trạng thái hiện tại & việc tiếp theo (cập nhật 2026-12-23, cuối phiên)
- **Đang chạy production:** https://familytree-green.vercel.app (Vercel project `family_tree`, database Turso).
  Dữ liệu: **129 người, 20 đời** (dữ liệu mẫu, thủy tổ Nguyễn Công Thịnh).
- **GitHub:** https://github.com/ncduy03/family_tree (repo CÔNG KHAI — không ghi ID/token/đường dẫn bí mật vào repo), nhánh `main` — push = Vercel tự deploy.
- Deploy lại / đổi biến môi trường: qua Vercel dashboard, hoặc Vercel CLI/API (deploy từ git, **KHÔNG** `vercel deploy` từ thư mục local
  vì có thể upload `server/.env` chứa token). Chi tiết vận hành riêng tư lưu ngoài repo (bộ nhớ của trợ lý trên máy người dùng).
- **Cài đặt Vercel đúng:** Root Directory TRỐNG, Framework Other, Node 22.x. Env: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET`, `NODE_ENV`.
- **Token Turso:** nằm trong `server/.env` (gitignored) và env Vercel. Đổi token: cập nhật CẢ HAI rồi redeploy. Người dùng đã từng bấm
  "Invalidate all tokens" làm web lỗi 500 → nhắc: tạo token mới & cập nhật Vercel TRƯỚC, rồi mới thu hồi token cũ.
- `server/.env` có token → `npm run dev` local đọc/ghi THẲNG dữ liệu production. Thêm `#` trước `TURSO_AUTH_TOKEN` để dùng file local.
- **Việc người dùng cần làm / có thể làm tiếp:** đổi mật khẩu `admin` (mặc định `admin123`) nếu chưa đổi; nhập dữ liệu thật thay dữ liệu mẫu;
  4 tính năng đang tạm tắt (Lịch giỗ, Bảng tin, Tư liệu, Sổ quỹ — `client/src/config/features.js`); Tư liệu cần kho lưu trữ ngoài (Vercel Blob) mới chạy trên Vercel.
- **Kiểm thử UI:** `playwright-core` + Edge (`channel: 'msedge'`) cài trong thư mục scratchpad của phiên (không nằm trong dự án) — cài lại khi cần.

## Dự án là gì
Web **gia phả "Dòng họ Nguyễn Công"** (tên lấy từ cài đặt `clanName`, UI tiếng Việt), tham khảo tính năng của caygiapha.com. Gồm:
- **Phả đồ** `/` — cây nhiều đời (kéo/zoom, thu gọn, ô "Số đời" mặc định 3 + Mở/Đóng toàn bộ, tìm kiếm không dấu, ô "Hiển thị từ" = xem theo nhánh `?root=id`,
  nhãn đời giữ số đời thật), panel chi tiết có **ngày giỗ âm lịch** + đếm ngược + **văn khấn**, **mộ phần** + chỉ đường, tư liệu.
- **Lịch giỗ & sự kiện** `/events`, **Bảng tin** `/news` (tin tức / tộc ước / gia huấn / bảng vàng), **Tư liệu** `/library`,
  **Sổ quỹ** `/fund` (cần đăng nhập), **In gia phả / PDF** `/book`, **Tài khoản của tôi** `/account`.
- **Quản trị** `/admin/*` — CRUD thành viên & quan hệ, **đề xuất/duyệt**, **nhật ký & khôi phục**, tài khoản & phân quyền, cài đặt (riêng tư/công khai), sao lưu.

## Stack
| Phần | Công nghệ |
|---|---|
| Backend | Node.js ≥ 20 (đang dùng 24), **Express 5**, database qua **`@libsql/client`** (async): file SQLite local hoặc **Turso** (khi có `TURSO_DATABASE_URL`), JWT, mật khẩu `crypto.scrypt` |
| Deploy | **Vercel** (`vercel.json`, `api/index.js`) + **Turso** — xem `docs/DEPLOY.md`. Repo: https://github.com/ncduy03/family_tree · Web: https://familytree-green.vercel.app (push `main` = tự deploy). `server/.env` có token Turso → `npm run dev` local đọc/ghi DỮ LIỆU THẬT trên Turso (comment `TURSO_AUTH_TOKEN` để dùng file local) |
| Frontend | React 18 + Vite 5 + React Router 6, CSS thuần, cây vẽ bằng CSS (không thư viện cây/UI) |
| Test | `node:test` — `server/test/api.test.js` (e2e API, DB tạm) + `server/test/utils.test.js` (âm lịch) |

ESM ở cả 2 phần (root `package.json` cũng `"type": "module"`). Không TypeScript. Dependency runtime phía server: `express` (v5), `jsonwebtoken`, `@libsql/client`.

## Lệnh (chạy ở thư mục gốc `family_tree/`)
```bash
npm run install:all   # cài deps cho root + server + client
npm run seed          # dữ liệu mẫu, KHÔNG ghi đè (chỉ thêm phần còn trống); seed:force = xoá & tạo lại
npm run seed:generations  # thêm tổ tiên cho đủ 20 đời + đổi nam giới cùng huyết thống sang họ "Nguyễn Công" (chạy lại an toàn)
#   (trong server/) node src/db/seed-generations.js --add-children  -> mỗi cặp vợ chồng thêm ngẫu nhiên 1–2 con (KHÔNG idempotent)
#   (trong server/) node src/db/seed-generations.js --unknown-years -> người sinh trước 1700 ngẫu nhiên không rõ năm sinh/mất
npm run dev           # server :4000 + client :5173 (Vite proxy /api -> :4000)
npm test              # 11 test: API + âm lịch
npm run build && npm start   # production: server phục vụ client/dist tại :4000
```
Tài khoản quản trị đầu tiên tạo tự động từ `ADMIN_USERNAME/ADMIN_PASSWORD` (mặc định `admin/admin123`) khi bảng `users` trống.

## Phân quyền
| Vai trò | Quyền |
|---|---|
| (khách) | Xem nếu `visibility=public`; không thấy SĐT/email; người còn sống bị ẩn ngày/tháng sinh + ghi chú (nếu `hideLivingDetails`) |
| `member` | Xem (kể cả khi riêng tư), xem sổ quỹ, gửi **đề xuất** thêm/sửa/xoá thành viên |
| `editor` | Sửa trực tiếp thành viên, bài viết, sổ quỹ, sự kiện, tư liệu |
| `admin`  | Tất cả + tài khoản, cài đặt, duyệt đề xuất, nhật ký & khôi phục, sao lưu |
Middleware: `optionalAuth`, `requireAuth`, `requireEditor`, `requireAdmin`, `requireViewer` (chặn khi riêng tư, gắn `req.settings`) — `server/src/middleware/auth.js`.

## Cấu trúc thư mục
```
family_tree/
├── CLAUDE.md · README.md
├── docs/  ARCHITECTURE.md · API.md · DATABASE.md · FEATURES.md · CHANGELOG.md
├── server/
│   ├── src/
│   │   ├── index.js · app.js (mount routes, error handler, serve client/dist) · config.js (.env)
│   │   ├── db/index.js (libsql: all/get/run/exec/transaction/ready; migration bảng schema_migrations) · db/migrations/NNN_*.sql
│   │   ├── db/local-sync.js (node:sqlite đồng bộ, CHỈ cho script seed) · db/seed.js · db/seed-generations.js · db/push-to-turso.js (npm run db:push)
│   │   ├── middleware/auth.js
│   │   ├── routes/ auth.js · persons.js · tree.js · admin.js (backup, users, settings, audit) · content.js (settings công khai, proposals, media, posts, fund, events)
│   │   ├── services/
│   │   │   ├── personService.js   FIELDS map, CRUD, quan hệ, snapshot, restoreFromAudit, sanitizePerson
│   │   │   ├── userService.js     tài khoản, scrypt, bootstrap admin
│   │   │   ├── proposalService.js đề xuất & duyệt
│   │   │   ├── auditService.js    logAudit, listAuditLogs
│   │   │   ├── mediaService.js    upload (body thô), file trong server/uploads
│   │   │   ├── contentService.js  posts, fund, events (+ export/import)
│   │   │   ├── settingsService.js · backupService.js
│   │   └── utils/ validate.js (parsePersonInput + helper) · httpError.js
│   ├── test/ api.test.js · utils.test.js
│   ├── data/ (DB, gitignored) · uploads/ (ảnh, gitignored)
└── client/src/
    ├── App.jsx (routes) · main.jsx · api/client.js (MỌI lời gọi API, mediaUrl) · context/AuthContext.jsx (user, settings, canEdit, isAdmin)
    ├── hooks/useStoredState.js
    ├── components/
    │   ├── FamilyTree/ buildTree.js (thuật toán cây) · FamilyTree.jsx (pan/zoom) · TreeNode.jsx · PersonCard.jsx (Avatar)
    │   ├── PersonDetailPanel.jsx · PersonPicker.jsx · Modal.jsx · PrayerModal.jsx · DiffTable.jsx · PrivateNotice.jsx (PageError)
    │   └── Layout.jsx · ProtectedRoute.jsx (roles)
    ├── pages/ TreePage · EventsPage · NewsPage · LibraryPage · FundPage · BookPage · AccountPage
    ├── pages/admin/ LoginPage · PersonListPage · PersonFormPage · ProposalsPage · HistoryPage · UsersPage · SettingsPage · BackupPage
    ├── utils/
    │   ├── lunar.js      âm lịch (thuật toán Hồ Ngọc Đức, UTC+7), can chi
    │   ├── memorial.js   ngày giỗ / sinh nhật / sự kiện sắp tới, văn khấn
    │   ├── personFields.js  nhãn trường + diff (đề xuất, nhật ký)
    │   └── format.js
    └── styles/ global.css (tokens, form, table) · tree.css (phả đồ) · features.css (các trang mới + @media print)
```

## Giao diện — hướng "Sơn mài" (chọn ngày 2026-12-23)
- Token màu & font ở đầu `client/src/styles/global.css`. **Luôn dùng token, không gán mã màu cứng.**
  Nền ngà `--bg`, bề mặt `--surface`, thanh menu son thẫm `--lacquer` + viền vàng `--accent` 2px, đỏ son `--primary`,
  đường nối cây `--line-tree`, giới tính `--male` / `--female`.
- Font (Google Fonts, có bộ chữ tiếng Việt, nạp trong `client/index.html`): tiêu đề `--font-display` = Noto Serif Display,
  nội dung `--font-ui` = Be Vietnam Pro. Tên trên thẻ phả đồ dùng display 700.
- Bề mặt phẳng: phân tách bằng đường kẻ 1px, bóng rất nhẹ (`--shadow`), chỉ panel nổi/hover dùng `--shadow-lg`.
- Phả đồ (CSS: `styles/tree-layout.css`, logic: `FamilyTree.jsx`): thẻ dọc (ảnh trên) cao cố định, rộng bằng nhau (`--card-w` đo bằng JS),
  mỗi đời một hàng + nhãn "Đời N" ở **lề trái**, vợ chồng nối bằng **1 gạch ngang** `.couple-link`, đường nối **SVG không mũi tên**,
  nối thẳng vào người con cùng huyết thống (thẻ đầu tiên trong `[data-couple]`). Năm sinh người còn sống không có "s.".
  Thẻ CHỈ hiện ảnh + họ tên + năm (không thêm dòng thứ 3); "con bà …" / "vợ hai" để trong tooltip `title`.
  Nền thẻ: nam men ngọc `--male-bg`, nữ hồng đào `--female-bg` (hài hoà với ngà/son/vàng); dâu/rể viền đứt, đã mất góc đen. Ảnh mặc định = chữ cái đầu của tên (`.avatar-initial`). Không quay lại vẽ đường nối bằng CSS pseudo-element.
- Bản mẫu so sánh 3 hướng: https://claude.ai/artifact/316EweFP1NtjjDH9Nr56m9

## Bật / tắt tính năng (client/src/config/features.js)
Đang **TẮT tạm thời** (2026-12-23): `events` (Lịch giỗ), `news` (Bảng tin), `library` (Tư liệu), `fund` (Sổ quỹ).
Tắt = ẩn menu, không đăng ký route (truy cập thẳng -> về `/`), ẩn mục "Tư liệu" trong khung chi tiết và tuỳ chọn "Kèm tộc ước"
ở trang In gia phả. Backend, API, dữ liệu vẫn giữ nguyên. Bật lại: đổi cờ thành `true`.

## Quy ước quan trọng
- **Chỉ `fullName` là bắt buộc.** Mọi trường khác tuỳ chọn; rỗng -> `null`. Ngày sinh/mất lưu 3 cột riêng (day/month/year).
- API **camelCase**, DB **snake_case**. Với `persons`, ánh xạ khai báo **một chỗ** trong `FIELDS` (`personService.js`) — mọi câu SQL sinh từ đó.
- Quan hệ gửi kèm khi tạo/sửa: `parentIds`, `spouseIds`, `childIds`. **Không gửi = giữ nguyên**, `[]` = xoá hết.
- **Nhiều vợ/chồng**: thứ tự `spouseIds` = thứ tự hôn nhân (`marriages.ordinal`, chỉ ghi khi ≥ 2), `spouseNotes` = ghi chú.
  Client: `index.spousesOf()` đã sắp theo ordinal, `index.marriageOf(a,b)`; `buildTree` gán `motherIndex` cho con (gom theo mẹ);
  `FamilyTree` vẽ mỗi nhóm con từ gạch nối thứ k; nhãn "Vợ cả/Vợ hai" dùng `spouseLabel()` trong `utils/format.js`.
- Ràng buộc quan hệ trong `replaceRelations()`: ≤ 2 cha/mẹ, không tự liên kết, không vòng lặp tổ tiên, không trùng vai trò → 400 + rollback.
- **Mọi thao tác ghi phải gọi `logAudit()`** (thành viên: lưu snapshot `before/after` để khôi phục được).
- Lỗi API: `{ error, details?: {field: msg}, code? }` (code `PRIVATE` = gia phả riêng tư cần đăng nhập). Thông báo **tiếng Việt**.
- Tính toán âm lịch / giỗ làm ở **client** (hàm thuần trong `client/src/utils`), test chạy bằng node ở `server/test/utils.test.js`.
- Regex với tiếng Việt: **không dùng `\b`** (JS coi chữ có dấu không phải word char) — dùng `( |$)`.
- Font serif in ấn dùng `'Times New Roman'` (Georgia thiếu glyph tiếng Việt trên Windows).
- Đổi schema: thêm `server/src/db/migrations/00X_*.sql` (không sửa file cũ).

## Checklist thêm một trường mới cho thành viên
1. Migration `ALTER TABLE persons ADD COLUMN ...`
2. Thêm 1 dòng vào `FIELDS` trong `personService.js`
3. `utils/validate.js` → `parsePersonInput`
4. Client: `PersonFormPage.jsx` (`EMPTY` + input), `PersonDetailPanel.jsx`, `utils/personFields.js` (nhãn), có thể `BookPage.jsx`
5. Test + cập nhật `docs/API.md`, `docs/DATABASE.md`, `docs/CHANGELOG.md`

## Chưa làm (cần dịch vụ ngoài) — xem docs/FEATURES.md
Đăng nhập Google/Facebook/Zalo (OAuth), email nhắc giỗ (SMTP), link mời tự đăng ký, quyền quản lý theo từng nhánh.

## Lưu ý môi trường (Windows)
- PowerShell 5.1 ghi file dễ hỏng UTF-8 → dùng công cụ Write/Edit. `sed` với `\b` trong Git Bash dễ sai escape → dùng Edit.
- Không nhúng template string (backtick) trong `node -e "..."` của Bash — shell sẽ nuốt mất; dùng Edit.
- Sửa 1 file nhiều lần liên tiếp trong cùng 1 giây (vd chuỗi `sed`) có thể khiến Vite dev server phục vụ bản cũ → `touch` file.
- Kiểm thử UI: `playwright-core` + Edge có sẵn (`channel: 'msedge'`), cài vào scratchpad, không thêm vào dự án.
