# Nhật ký thay đổi

Ghi lại mỗi lần thay đổi đáng kể (mới nhất ở trên) để các phiên làm việc sau nắm được bối cảnh.

## [3.0.0] — 2026-12-24 — Chuẩn bị deploy Vercel + Turso
- Database: chuyển từ `node:sqlite` (đồng bộ) sang **`@libsql/client`** (async) — cùng code chạy file SQLite local
  hoặc **Turso** (khi có `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`). `db/index.js`: `all/get/run/exec/transaction/ready`,
  transaction lồng nhau dùng chung qua `AsyncLocalStorage`. Migration theo bảng `schema_migrations` (tự chuyển từ `PRAGMA user_version`).
- Toàn bộ service, middleware, route chuyển sang async; nâng **Express 5** (tự bắt lỗi async; fallback SPA `/{*splat}`).
- Xoá thành viên tự dọn quan hệ/tham chiếu (không phụ thuộc ON DELETE CASCADE vì Turso có thể tắt foreign_keys).
- Script seed chạy trên file local qua `db/local-sync.js` (node:sqlite); `npm run db:push` chép dữ liệu local lên Turso.
- Vercel: `api/index.js` (export Express app), `vercel.json` (build client, rewrite /api, includeFiles migration). Hướng dẫn: `docs/DEPLOY.md`.
- Repo GitHub: https://github.com/ncduy03/family_tree

## [2.9.0] — 2026-12-23 — Tạm ẩn tính năng
- Thêm cờ tính năng `client/src/config/features.js`; tạm **tắt** Lịch giỗ, Bảng tin, Tư liệu, Sổ quỹ:
  ẩn menu, bỏ route (đường dẫn cũ chuyển về phả đồ), ẩn mục "Tư liệu" ở khung chi tiết và "Kèm tộc ước" ở trang In gia phả.
  Backend & dữ liệu giữ nguyên — bật lại bằng cách đổi cờ thành `true`.

## [2.8.1] — 2026-12-23 — Không rõ năm sinh / năm mất
- Hiển thị: thẻ phả đồ dùng `yearsLabel()` (`utils/format.js`): "1920 – ?", "? – 1995", "Không rõ năm" (đã mất, không rõ cả hai),
  "Không rõ năm sinh" (còn sống). Bảng quản trị: không rõ năm -> dấu gạch "—" (giống người còn sống ở cột Năm mất).
  Khung chi tiết & sách in: "Ngày sinh: Không rõ".
- `seed-generations.js --unknown-years`: người sinh trước 1700 ngẫu nhiên không rõ năm sinh và/hoặc năm mất.
  Đã chạy: 16 người không rõ năm sinh, 15 người không rõ năm mất (gồm cả thủy tổ).
- Chú thích phả đồ: "①② Số thứ tự của vợ"; bỏ dòng hướng dẫn kéo/lăn chuột. Bỏ nút "Vừa khung" (phả đồ vẫn tự căn khi đổi số đời/gốc).

## [2.8.0] — 2026-12-23
- **Bỏ chức năng cách xưng hô**: xoá `client/src/utils/kinship.js` và test của nó; bỏ xưng hô trên thẻ (tooltip), hộp xưng hô trong khung
  chi tiết, mục "Tôi là ai" và "Cách xưng hô theo miền" ở trang Tài khoản của tôi. (Trường `users.person_id` và API `/auth/me/person`
  vẫn giữ — quản trị vẫn gắn được tài khoản với người trên phả đồ.)
- Phả đồ: đường nối xuống con **xuất phát từ chính gạch nối giữa bố và mẹ** (giữa chiều cao thẻ) thay vì từ đáy thẻ — liền mạch, không hở.

## [2.7.1] — 2026-12-23
- Phả đồ: bỏ viền vàng làm nổi bật thẻ "bản thân" (người gắn với tài khoản); viền vàng chỉ còn cho thẻ đang chọn.
- Quản lý thành viên: thêm bộ lọc **Đời** (các đời đang có) và **Giới tính** (Nam/Nữ/Khác/Chưa rõ) cạnh ô tìm tên,
  dòng "Tìm thấy N người" và nút "Xoá lọc".

## [2.7.0] — 2026-12-23 — Số đời hiển thị
- Thanh công cụ phả đồ: ô nhập **Số đời** (mặc định **3**, tính từ người ở ô "Hiển thị từ"), nút **Mở toàn bộ** / **Đóng toàn bộ**;
  sau mỗi thao tác phả đồ tự căn vừa khung. Đổi người gốc / dữ liệu thì áp lại số đời ngay trong cùng lần render
  (trạng thái thu gọn gắn với `forest` trong TreePage). Tìm người nằm ngoài nhánh đang xem: về toàn bộ dòng họ và mở đường tới người đó.
- Chú thích: bỏ "Dâu / Rể" và "Vợ chồng".

## [2.6.1] — 2026-12-23
- Thẻ phả đồ chỉ còn **ảnh + họ tên + năm sinh–mất**: bỏ dòng thứ 3 (xưng hô, "Con bà …", "Vợ hai · Tục huyền");
  các thông tin đó chuyển vào tooltip khi rê chuột, và vẫn có trong khung chi tiết. Thẻ thấp lại (`--card-h` 104 → 86px).
  Thẻ tham chiếu ("↪ xem ở nhánh khác") vẫn giữ dòng ghi chú.
- Thẻ phả đồ: không ghi "Tổ tiên đời thứ N" (người cách "tôi" quá 4 đời) — vẫn xem được trong khung chi tiết.
- `seed-generations.js`: cặp vợ chồng chưa có con chung được thêm 1–2 con; tuỳ chọn `--add-children` thêm ngẫu nhiên 1–2 con
  cho MỌI cặp (năm sinh trong khoảng mẹ 19–42 tuổi, ≤ 2023; con của con gái mang họ chồng). Đã chạy 1 lần:
  129 người, 20 đời, mỗi cặp có 2–6 con.

## [2.6.0] — 2026-12-23 — Dữ liệu mẫu 20 đời, họ Nguyễn Công
- Script mới `npm run seed:generations` (`server/src/db/seed-generations.js`): thêm tổ tiên phía trên người gốc cho đủ **20 đời**
  (thủy tổ Nguyễn Công Thịnh, sinh 1462), mỗi đời có anh chị em và nhánh phụ, một đời "một ông hai bà"; ngẫu nhiên có hạt giống cố định;
  chạy lại an toàn. Sau đó đổi toàn bộ **nam giới cùng huyết thống** thành "Nguyễn Công <tên>" (con gái giữ "Nguyễn Thị", dâu/rể giữ nguyên),
  cập nhật cả tên trong bảng tin & sổ quỹ. Dữ liệu hiện tại: 87 người, 20 đời.
- `seed.js` (dữ liệu gốc 4 đời) đổi tên nam giới sang họ Nguyễn Công.
- Quản lý thành viên: bảng rộng gần hết màn hình (`.container.wide`, `.table.compact`) — đủ cột không phải kéo ngang ở 1440px;
  bỏ tag "Đã mất" ở cột tên (đã có cột Năm mất); danh sách sắp theo **đời rồi năm sinh**.
- Phả đồ: nhãn "Đời" tự thu nhỏ khi zoom xa để không chồng lên nhau.

## [2.5.1] — 2026-12-23
- Quản lý thành viên: thêm cột **Đời** (tính từ phả đồ bằng `generationMap()` trong `buildTree.js`, dâu/rể cùng đời với vợ/chồng),
  thay cột "Ngày sinh" bằng 2 cột **Năm sinh** và **Năm mất** ("?" nếu đã mất nhưng chưa rõ năm).

## [2.5.0] — 2026-12-23 — Thanh công cụ phả đồ
- Bỏ ô "Tôi là", ô chọn miền và ô "Tất cả các đời / Hiện N đời" khỏi thanh công cụ.
  "Tôi là" lấy từ tài khoản đã gắn với người trên phả đồ; miền xưng hô chọn ở **Tài khoản của tôi** (lưu trên trình duyệt, mặc định Bắc).
- Thêm ô **"Hiển thị từ"** — combo box có tìm kiếm không dấu (`components/RootCombobox.jsx`, ↑ ↓ Enter Esc),
  danh sách người trong họ nhóm theo đời; mặc định hiện **tên + năm sinh cụ ông đời 1** (= xem toàn bộ dòng họ).
  Chọn người khác → hiện người đó và con cháu (`?root=id`); chọn lại cụ đời 1 → về toàn bộ.
  Nhãn "Đời N" giữ **số đời thật** của dòng họ khi xem theo nhánh (`buildForest(data, rootId, rootGeneration)`).

## [2.4.1] — 2026-12-23
- Quản lý thành viên: bỏ bộ lọc giới tính; tách cột "Cha / Mẹ" thành 2 cột **Cha** và **Mẹ** (xác định theo giới tính, chưa rõ thì điền vào ô trống).
- Sửa lỗi: nút × đóng khung chi tiết bị cuộn mất — nay dính cố định ở góc trên (`position: sticky`, nền tròn).
- Phả đồ: gấp đôi khoảng cách ngang giữa các thẻ cùng hàng (`--sib-gap` 20px → 40px giữa 2 thẻ anh em; gạch nối vợ chồng 32px; giữa các dòng họ gốc 96px).

## [2.4.0] — 2026-12-23 — Một người nhiều vợ/chồng
- Migration `003_marriage_order.sql`: `marriages.ordinal` (1 = vợ cả / chồng thứ nhất) và `marriages.note` ("Tục huyền", "Đã ly hôn"...).
- API: thứ tự trong `spouseIds` = thứ tự hôn nhân (khi có ≥ 2 vợ/chồng); `spouseNotes: { [id]: note }`; chi tiết trả `marriageOrdinal`, `marriageNote`; `/tree` trả `ordinal`, `note`.
  Sửa từ phía người chỉ có 1 vợ/chồng (vd bà vợ hai) **không** ghi đè thứ tự đã lưu. Nhật ký/khôi phục giữ cả ghi chú hôn nhân.
- Phả đồ: các bà xếp theo thứ tự, mang số ①②③; con được **gom theo mẹ** và mang cùng số; đường nối mỗi nhóm con
  đi xuống từ gạch nối của đúng bà đó (thanh ngang các nhóm so le). Con không rõ mẹ đi xuống từ giữa thẻ người cha.
- Form: bảng "Thứ tự hôn nhân & ghi chú" (↑ ↓ sắp xếp, gợi ý ghi chú); "+ Thêm con" cho người nhiều vợ/chồng hiện nút chọn nhanh mẹ/cha.
- Khung chi tiết & sách in: "Vợ cả: …", "Vợ hai: … · Tục huyền". So sánh đề xuất/nhật ký hiện được việc đổi thứ tự vợ.
- Dữ liệu minh hoạ: ông Nguyễn Văn Hùng — vợ cả Đỗ Thị Thu (con Nguyễn Văn Phát), vợ hai Lý Thị Ngọc "Tục huyền" (con Nguyễn Thị Yến).
- Test mới: thứ tự hôn nhân & ghi chú (12 test).

## [2.3.0] — 2026-12-23 — Tinh chỉnh phả đồ & đổi tên
- Đổi tên web thành **Dòng họ Nguyễn Công** (cài đặt `clanName`, mặc định mới, tiêu đề trang; thanh menu chỉ hiện tên dòng họ).
- Thẻ trở lại dạng dọc: **ảnh ở trên**, chữ ở dưới (vẫn rộng bằng nhau, tên không xuống dòng).
- Nhãn "Đời N" chuyển sang **lề trái**; bỏ **mũi tên** ở đường nối; gạch nối vợ chồng còn **1 nét**.
- Người còn sống: bỏ chữ "s." trước năm sinh.
- Màu nền thẻ hài hoà với giao diện Sơn mài: nam **men ngọc** (#E3EBE6, sọc #3D5E57), nữ **hồng đào** (#F5E3D8, sọc #9A4A3A).

## [2.2.0] — 2026-12-23 — Phả đồ dạng hàng theo đời
- Thẻ thành viên dạng ngang, **rộng bằng nhau** = tên dài nhất (đo bằng JS), họ tên không xuống dòng; thẻ cao cố định.
- Mỗi đời một hàng, dải nền xen kẽ, **nhãn "Đời N" ở lề phải**; bỏ huy hiệu "Đời x" trên từng thẻ.
- Vợ chồng nối bằng **gạch đôi "="** thay cho trái tim.
- Đường nối vẽ bằng **SVG**: xuất phát từ gạch nối vợ chồng, **mũi tên chỉ vào người con cùng huyết thống** (không chỉ vào giữa cặp vợ chồng).
- Nền thẻ **xanh nước biển nhạt (nam) / hồng nhạt (nữ)** đậm hơn; dâu/rể viền nét đứt; đã mất có góc đen.
- Trên thẻ hiển thị cách xưng hô so với "Tôi" (vd "Ông nội", "Chú họ", "Tôi"); nhãn "Con bà X" rút gọn theo tên.
- Chú thích mới dưới phả đồ. CSS phả đồ tách ra `client/src/styles/tree-layout.css`.

## [2.1.0] — 2026-12-23 — Giao diện "Sơn mài"
Chọn hướng A trong 3 phương án (Sơn mài · Giấy dó & mực tàu · Ngọc & đồng).
- Bảng màu mới: nền ngà, thanh menu son thẫm gần đen với viền vàng thếp 2px, đỏ son thẫm hơn, vàng thếp làm màu nhấn.
- Font: Noto Serif Display (tiêu đề, tên trên phả đồ) + Be Vietnam Pro (nội dung), nạp từ Google Fonts.
- Thẻ phả đồ phẳng: viền mảnh + sọc màu giới tính trên đầu, bỏ gradient & bóng đậm; ảnh mặc định là chữ cái đầu của tên thay cho emoji.
- Menu: mục đang chọn gạch chân vàng thay vì nền sáng; khung cặp vợ chồng kẻ mảnh; tim nối vợ chồng màu vàng.
- Gom các mã màu gán cứng về token trong `global.css`.

## [2.0.0] — 2026-12-23
Bổ sung tính năng tham khảo từ caygiapha.com ("9 lý do nên lập gia phả online"). Đối chiếu chi tiết: `docs/FEATURES.md`.

**Dữ liệu** — migration `002_features.sql`
- Hồ sơ mở rộng: tên húy/thường gọi, tên tự, thụy hiệu, Hán Nôm, quê quán, nghề nghiệp, SĐT, email, ảnh đại diện.
- Ngày giỗ âm lịch (ngày/tháng/nhuận), người lo giỗ; mộ phần: nơi an táng + tọa độ.
- Bảng mới: `users`, `proposals`, `audit_logs`, `media`, `posts`, `fund_transactions`, `events`, `settings`.

**Backend**
- Nhiều tài khoản (scrypt), 3 vai trò admin/editor/member; admin đầu tiên tạo từ `.env`.
- Đề xuất thay đổi → duyệt/từ chối. Nhật ký mọi thao tác + khôi phục thành viên (kể cả đã xoá, kèm quan hệ).
- Chế độ công khai/riêng tư, che thông tin người còn sống & liên hệ với khách.
- Tư liệu: upload body thô (ảnh/PDF), gắn với thành viên, đặt ảnh đại diện.
- Bảng tin (tin tức/tộc ước/gia huấn/bảng vàng), sổ quỹ (thu/chi/tồn), sự kiện (âm/dương, hằng năm, người phụ trách).
- Sao lưu JSON v2 (thêm posts, fund, events, settings; vẫn nhập được v1). `transaction()` lồng được.
- `personService` dùng bảng `FIELDS` cho mọi câu SQL.

**Frontend**
- Menu mới: Phả đồ · Lịch giỗ · Bảng tin · Tư liệu · Sổ quỹ · In gia phả · menu tài khoản (badge đề xuất chờ duyệt).
- Phả đồ: "Tôi là" + miền → xưng hô tự động; giới hạn số đời; ảnh đại diện; huy hiệu "Tôi"; tìm theo tên thường gọi.
- Panel chi tiết: xưng hô, ngày giỗ lần tới + đếm ngược + văn khấn, mộ phần + chỉ đường Google Maps, tư liệu.
- Trang Lịch giỗ & sự kiện, Bảng tin, Thư viện tư liệu, Sổ quỹ, Sách gia phả (in/PDF), Tài khoản của tôi.
- Quản trị: Duyệt đề xuất (bảng so sánh), Nhật ký thay đổi (chi tiết + khôi phục), Tài khoản, Cài đặt dòng họ.
- Form thành viên: các trường mới, đổi ảnh, "Tính từ ngày mất" (dương → âm), "Vị trí hiện tại" (GPS), dán tọa độ.
- Thư viện thuần: `utils/lunar.js` (âm lịch), `utils/kinship.js` (xưng hô), `utils/memorial.js`.

**Kiểm thử**: 11 test (`npm test`) + e2e trình duyệt (Edge headless) cho toàn bộ luồng.
Đã sửa lỗi phát hiện khi test: regex `\b` không khớp chữ có dấu (chồng của cô/chị bị gọi sai); font Georgia thiếu dấu tiếng Việt khi in.

## [1.0.0] — 2026-12-23
Khởi tạo dự án.
- Backend Express 4 + SQLite (`node:sqlite`), CRUD thành viên, quan hệ vợ chồng & cha mẹ – con (≤ 2 cha/mẹ, chặn vòng lặp).
- Chỉ họ tên bắt buộc; ngày/tháng/năm sinh nhập riêng từng phần.
- Đăng nhập admin 1 tài khoản (JWT), export/import JSON, seed 16 người / 4 đời.
- Frontend React: phả đồ pan/zoom, thu gọn nhánh, tìm kiếm không dấu, xem theo nhánh; admin danh sách + form với chọn quan hệ.
