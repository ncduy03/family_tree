# Kiến trúc

## Tổng quan
```
Trình duyệt ──► React SPA (client/) ──fetch /api/*──► Express (server/) ──► SQLite (server/data) + file (server/uploads)
```
- **Dev**: Vite :5173 proxy `/api` → Express :4000.
- **Production**: Express phục vụ `client/dist` + fallback `index.html`; một cổng :4000.

## Backend (`server/`)
| Lớp | File | Trách nhiệm |
|---|---|---|
| Route | `src/routes/*.js` | Nhận request, gắn middleware quyền, gọi validate + service |
| Middleware | `src/middleware/auth.js` | JWT (`sub` = user id, nạp user từ DB mỗi request), `requireViewer/Auth/Editor/Admin` |
| Validate | `src/utils/validate.js` | `parsePersonInput()` + helper (`parseText`, `parseEnum`, …), ném 400 kèm `details` |
| Service | `src/services/*.js` | Toàn bộ SQL + nghiệp vụ; mọi thao tác ghi gọi `logAudit()` |
| DB | `src/db/index.js` | `DatabaseSync`, `transaction()` lồng được (SAVEPOINT), migration theo `user_version` |

Database qua `@libsql/client` (async; file local hoặc Turso). Service/route đều async — **Express 5** tự chuyển lỗi của handler async tới error handler.
Transaction: `transaction(fn)` dùng `AsyncLocalStorage`; gọi lồng nhau (duyệt đề xuất → tạo thành viên) dùng chung transaction ngoài.
Trên Vercel: `api/index.js` export Express app; lần gọi đầu mỗi cold start chạy `ready()` (migration) + tạo admin đầu tiên.

### Thành viên (`personService.js`)
- `FIELDS`: bảng ánh xạ camelCase ↔ snake_case — sinh câu INSERT/UPDATE, `toPerson()`.
- `replaceRelations()` (trong transaction): ghi lại liên kết được gửi, rồi kiểm tra sau khi ghi (≤ 2 cha/mẹ, trùng vai trò, vòng lặp bằng CTE đệ quy tổ tiên). Lỗi → rollback.
- `getSnapshot(id)` = `{ person, parentIds, spouseIds, childIds }` — lưu vào `audit_logs.before/after`.
- `restoreFromAudit(logId)`: mục `create` → xoá; mục khác → ghi lại snapshot `before` (INSERT với id cũ nếu đã xoá), quan hệ tới người không còn tồn tại bị bỏ qua.
- `sanitizePerson()`: che thông tin với khách theo cài đặt.

### Đề xuất (`proposalService.js`)
Thành viên `POST /proposals` (payload được validate ngay). Admin duyệt → gọi `createPerson/updatePerson/deletePerson` trong transaction lồng (nhật ký ghi người duyệt + "duyệt đề xuất #id của X").

### Tư liệu (`mediaService.js`)
Upload dạng **body thô** (`express.raw`) — không cần multer. Chỉ nhận JPEG/PNG/WEBP/GIF/PDF, tên file ngẫu nhiên, phục vụ với `X-Content-Type-Options: nosniff`. `setAsAvatar=1` gán ảnh đại diện.

### Quyền riêng tư
`settings.visibility = private` → mọi route xem (👁) trả 401 `code: PRIVATE` khi chưa đăng nhập. Sổ quỹ luôn cần đăng nhập.

## Frontend (`client/`)
- `api/client.js`: wrapper fetch, JWT trong localStorage (`ft_token`), 401 (không phải PRIVATE) → đăng xuất. `mediaUrl(id)` gắn `?token=`.
- `context/AuthContext.jsx`: `user`, `settings` (tên dòng họ… → tiêu đề trang), `canEdit`, `isAdmin`.
- `ProtectedRoute roles={[...]}` bảo vệ route.
- `components/PrivateNotice.jsx` (`PageError`): màn hình "riêng tư, vui lòng đăng nhập".

### Phả đồ (`pages/TreePage.jsx`)
1. `GET /api/tree` một lần → `buildIndex()` (map tra cứu) + `buildForest(data, rootId)` (cây hiển thị).
2. `FamilyTree` render `<ul><li>` lồng nhau **chỉ để xếp vị trí**; pan/zoom bằng `transform`. Sau mỗi render (useLayoutEffect):
   - **Độ rộng thẻ**: đo chữ dài nhất (`.pc-text > span`, nowrap) → biến CSS `--card-w` trên `.tree` → mọi thẻ rộng bằng nhau, tên không xuống dòng. Đo lại khi font web tải xong.
   - **Đường nối (SVG `.tree-lines`)**: từ giữa gạch "=" của cặp cha mẹ (hoặc giữa thẻ nếu không có vợ/chồng) xuống thanh ngang ở giữa khoảng cách 2 đời, rồi nối thẳng (không mũi tên) vào **thẻ người con cùng huyết thống** (thẻ đầu tiên của cặp `[data-couple]`).
   - **Dải đời**: thẻ cao cố định (`--card-h`) nên mỗi đời nằm trên một hàng; gom thẻ theo `data-gen` → dải nền xen kẽ (`.gen-bands`, dưới cây) và nhãn "Đời N" ở lề trái khung nhìn (`.gen-labels`, trên cây). `fit()` chừa cột `LABEL_GUTTER` bên trái cho nhãn.
   - Tự căn vừa khung khi đổi dữ liệu/độ rộng thẻ, trừ khi người dùng đã tự kéo/zoom.
   - Thẻ hiển thị cách "tôi" gọi người đó (`kinMap` tính ở TreePage bằng `relate`).
3. Panel chi tiết tính ngày giỗ (`nextMemorial`), tải tư liệu của người đó. (Chức năng xưng hô đã bỏ ở v2.8.0.)

### Thuật toán `buildForest` (`components/FamilyTree/buildTree.js`)
- Node = người chính + vợ/chồng + con (con của người chính ∪ con riêng của vợ/chồng vẽ tại đây).
- Gốc = người không có cha mẹ và không có vợ/chồng nào có cha mẹ (dâu/rể đứng cạnh). Cặp gốc → ưu tiên nam. Gốc sắp theo số hậu duệ.
- Mỗi người vẽ đầy đủ 1 lần; lần sau là thẻ tham chiếu (khi 2 nhánh trong họ lấy nhau).
- Thứ tự con: `siblingOrder` → năm/tháng/ngày sinh → id.

### Âm lịch (`utils/lunar.js`)
Thuật toán thiên văn Hồ Ngọc Đức, múi giờ UTC+7: `solarToLunar`, `lunarToSolar` (có tháng nhuận), `lunarMonthLength`,
`nextLunarAnniversary` (tháng thiếu không có ngày 30 → lấy ngày 29; giỗ theo tháng thường), `canChiYear`.

### Ngày giỗ & sự kiện (`utils/memorial.js`)
`getDeathLunar(p)`: ưu tiên ngày giỗ âm đã nhập, nếu không có thì quy đổi từ ngày mất dương lịch đủ ngày/tháng/năm.
`nextMemorial`, `nextBirthday`, `nextEventOccurrence`, `buildPrayer` (văn khấn mẫu điền sẵn).

### Sách in (`pages/BookPage.jsx`)
Duyệt cây theo chiều rộng để gom theo đời, đánh số `[đời.thứ tự]`. CSS `@media print` (features.css): ẩn menu, ngắt trang mỗi đời, khổ A4.

## Bảo mật
- Đổi `ADMIN_PASSWORD`, `JWT_SECRET` ở production. Mật khẩu: scrypt + salt; so sánh `timingSafeEqual`.
- Giới hạn đăng nhập sai theo IP (bộ nhớ). Upload giới hạn loại & dung lượng.
- Nội dung bài viết/ghi chú hiển thị dạng text (không render HTML) → tránh XSS.

## Hướng mở rộng
Email nhắc giỗ (SMTP + cron), OAuth Google/Facebook/Zalo, link mời, quyền theo nhánh, ảnh thu nhỏ (thumbnail) cho tư liệu.
