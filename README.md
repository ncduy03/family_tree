# 🌳 Gia Phả Dòng Họ

Web lập và xem gia phả dòng họ trực tuyến.

**Xem & tra cứu**
- **Phả đồ** nhiều đời: vợ chồng đứng cạnh nhau, kéo/zoom, thu gọn nhánh, chọn số đời hiển thị, tìm kiếm không dấu, xem riêng nhánh của một người.
- **Lịch giỗ & sự kiện**: tự đổi ngày giỗ âm lịch sang dương lịch mỗi năm, đếm ngược, giỗ lần thứ mấy, người lo giỗ, **văn khấn** điền sẵn; giỗ tổ, họp họ, tảo mộ.
- **Mộ phần**: nơi an táng, tọa độ, nút **chỉ đường** Google Maps.
- **Thư viện tư liệu**: ảnh xưa, sắc phong, bằng khen, gia phả Hán Nôm, văn bia (ảnh/PDF).
- **Bảng tin**, **tộc ước**, **gia huấn**, **bảng vàng**; **sổ quỹ họ** minh bạch thu – chi – tồn quỹ.
- **In sách gia phả / xuất PDF** theo từng đời.

**Quản lý & cộng tác**
- Thông tin mỗi người: **họ và tên (bắt buộc duy nhất)**, tên húy, tên tự, thụy hiệu, tên Hán Nôm, giới tính, ngày/tháng/năm sinh (nhập từng phần), quê quán, nghề nghiệp, liên hệ, ngày mất, ngày giỗ âm lịch, nơi an táng, tiểu sử, ảnh; quan hệ **cha mẹ – vợ chồng – con cái**.
- **Nhiều tài khoản, 3 vai trò**: Quản trị · Biên tập · Thành viên. Thành viên gửi **đề xuất**, quản trị **duyệt**.
- **Nhật ký thay đổi** & **khôi phục** khi sửa/xoá nhầm.
- **Công khai / riêng tư**, tự che thông tin người còn sống và số điện thoại/email với người ngoài.
- Sao lưu / khôi phục JSON.

## Yêu cầu
**Node.js ≥ 22.13** (khuyên dùng Node 24). Không cần cài database — dùng SQLite có sẵn trong Node.

## Cài đặt & chạy
```bash
cd family_tree
npm run install:all                   # cài thư viện cho server và client
cp server/.env.example server/.env    # (tuỳ chọn) đổi mật khẩu admin, JWT_SECRET
npm run seed                          # (tuỳ chọn) dữ liệu mẫu — không ghi đè dữ liệu đang có
npm run dev                           # chạy backend + frontend
```
- Trang web: http://localhost:5173
- Đăng nhập: http://localhost:5173/admin/login — mặc định `admin` / `admin123`

## Chạy production
```bash
npm run build && npm start    # http://localhost:4000 (API + giao diện)
```
Bắt buộc đặt `ADMIN_PASSWORD`, `JWT_SECRET` trong `server/.env`. Dữ liệu cần sao lưu: `server/data/` và `server/uploads/`.

## Các lệnh
| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy server (:4000) + client (:5173) |
| `npm run build` / `npm start` | Build frontend / chạy production |
| `npm run seed` / `npm run seed:force` | Dữ liệu mẫu (không ghi đè) / xoá hết & tạo lại |
| `npm run seed:generations` | Thêm tổ tiên mẫu cho đủ 20 đời, đổi nam giới trong họ sang "Nguyễn Công" |
| `npm test` | Test API + âm lịch |

## Hướng dẫn sử dụng
Xem [docs/FEATURES.md](docs/FEATURES.md) (hướng dẫn nhanh, bảng đối chiếu tính năng).

## Deploy lên Vercel
Xem [docs/DEPLOY.md](docs/DEPLOY.md) (Vercel + Turso).

## Tài liệu kỹ thuật
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — kiến trúc, thuật toán phả đồ / âm lịch
- [docs/API.md](docs/API.md) — REST API & phân quyền
- [docs/DATABASE.md](docs/DATABASE.md) — cơ sở dữ liệu & migration
- [docs/DEPLOY.md](docs/DEPLOY.md) — triển khai Vercel + Turso
- [docs/CHANGELOG.md](docs/CHANGELOG.md) — lịch sử thay đổi
- [CLAUDE.md](CLAUDE.md) — ghi chú cho AI trợ lý lập trình
