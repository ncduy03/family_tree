# Triển khai lên Vercel + Turso

**Đang chạy:** https://familytree-green.vercel.app (Vercel project `family_tree`, team `ncduy`;
Turso DB `familytree-ncduy03`, vùng aws-ap-southeast-1). Mỗi lần push nhánh `main` Vercel tự deploy lại.
Cài đặt project đúng: Root Directory **trống**, Framework **Other**, Node **22.x** (đã chỉnh 2026-12-23).

Vercel chạy server dạng serverless (ổ đĩa chỉ đọc, mất dữ liệu sau mỗi lần khởi động) nên database dùng
**Turso** — SQLite trên cloud, tương thích hoàn toàn với SQL của dự án. Cùng một bộ code:
- Không có `TURSO_DATABASE_URL` → dùng file SQLite local (`server/data/family_tree.db`).
- Có `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` → dùng Turso.

## 1. Tạo database trên Turso
1. Đăng ký tại https://turso.tech (đăng nhập bằng GitHub được, gói Free đủ dùng).
2. **Create Database** → đặt tên (vd `gia-pha`), chọn vùng gần Việt Nam (Singapore / Tokyo).
3. Trong trang database:
   - Copy **Database URL** (dạng `libsql://gia-pha-<tên>.turso.io`).
   - **Generate Token** (quyền Read & Write, không hết hạn) → copy token.

## 2. Đưa dữ liệu hiện có lên Turso (chạy trên máy)
Thêm vào `server/.env`:
```env
TURSO_DATABASE_URL=libsql://gia-pha-xxx.turso.io
TURSO_AUTH_TOKEN=eyJ...
```
Rồi chạy ở thư mục gốc:
```bash
npm run db:push            # chép toàn bộ dữ liệu local (thành viên, tài khoản, cài đặt, nhật ký...) lên Turso
npm run db:push -- --force # (nếu cần) xoá dữ liệu trên Turso rồi chép lại
```
> Sau khi đẩy xong, **xoá/comment 2 dòng TURSO khỏi `server/.env`** nếu muốn chạy local bằng file SQLite như cũ
> (khi còn 2 dòng này, `npm run dev` sẽ đọc/ghi thẳng vào Turso). Script seed chỉ chạy trên file local.

## 3. Deploy lên Vercel
1. Vào https://vercel.com → **Add New… → Project** → **Import** repo `ncduy03/family_tree`.
2. Giữ nguyên cấu hình (đã có `vercel.json`: build `client`, function `api/index.js`). Framework Preset: **Other**.
   **Root Directory phải để TRỐNG (thư mục gốc repo)** — KHÔNG chọn `client` (lỗi thường gặp: `ENOENT .../client/server/package.json`).
   Tắt hết các công tắc Override (Build / Output / Install Command) để dùng `vercel.json`.
3. Mục **Environment Variables**, thêm:

| Tên | Giá trị |
|---|---|
| `TURSO_DATABASE_URL` | Database URL ở bước 1 |
| `TURSO_AUTH_TOKEN` | Token ở bước 1 |
| `JWT_SECRET` | chuỗi ngẫu nhiên dài (vd 64 ký tự) |
| `ADMIN_USERNAME` | tên đăng nhập quản trị (chỉ dùng khi DB chưa có tài khoản nào) |
| `ADMIN_PASSWORD` | mật khẩu quản trị (như trên) |

> Không cần đặt `NODE_ENV`. (Nếu đặt `NODE_ENV=production` cho cả bước Build, npm sẽ bỏ qua devDependencies như Vite —
> `vercel.json` đã thêm `--include=dev` để tránh lỗi này.)

4. **Deploy**. Xong sẽ có link dạng `https://family-tree-xxx.vercel.app`.
5. Mỗi lần `git push` lên nhánh `main`, Vercel tự deploy lại.

> Nếu đã `db:push` dữ liệu local thì tài khoản cũ (vd `admin` / `admin123`) cũng được chép lên —
> **đổi mật khẩu ngay** sau khi đăng nhập (Quản trị → Tài khoản).

## Cấu trúc liên quan
- `api/index.js` — serverless function, export Express app (`server/src/app.js`).
- `vercel.json` — lệnh cài đặt/build, thư mục `client/dist`, rewrite `/api/*` → function, còn lại → `index.html` (React Router);
  `includeFiles` đưa thư mục migration vào function (migration tự chạy ở lần gọi đầu tiên).
- `server/src/db/index.js` — chọn Turso hay file local theo biến môi trường.
- `server/src/db/push-to-turso.js` — script `npm run db:push`.

## Giới hạn hiện tại trên Vercel
- **Tư liệu (ảnh/PDF)** lưu trên ổ đĩa → không dùng được trên Vercel (tính năng đang tắt ở `client/src/config/features.js`).
  Muốn bật cần chuyển sang kho lưu trữ ngoài (vd Vercel Blob).
- Giới hạn đăng nhập sai lưu trong bộ nhớ của từng function instance (không chia sẻ giữa các instance).
