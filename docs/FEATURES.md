# Tính năng & hướng dẫn sử dụng

Tham khảo danh sách tính năng của caygiapha.com ("9 lý do nên lập gia phả online") và đối chiếu với dự án.

## Đối chiếu tính năng

| Tính năng tham khảo | Trạng thái | Ở đâu |
|---|---|---|
| Chống thất lạc: lưu trên máy chủ, tải về file | ✅ | Quản trị → Sao lưu (JSON) + file `server/data/*.db` |
| Xem từ xa qua link (Zalo, Messenger) | ✅ | Chế độ **Công khai**: gửi link phả đồ; giao diện điện thoại |
| Ghi lại kịp thời từ điện thoại | ✅ | Giao diện responsive, chụp ảnh tư liệu, lấy tọa độ mộ bằng GPS |
| Cùng góp sức, đề xuất → duyệt | ✅ | Vai trò Thành viên gửi đề xuất; Quản trị → Duyệt đề xuất |
| Nhật ký sửa & khôi phục | ✅ | Quản trị → Nhật ký thay đổi (khôi phục thành viên, kể cả đã xoá) |
| Tài khoản do quản trị tạo cho người lớn tuổi | ✅ | Quản trị → Tài khoản |
| Ngày giỗ âm lịch → dương lịch, đếm ngược | ✅ | Lịch giỗ; panel chi tiết thành viên |
| Nhắc giỗ, giỗ tổ, họp họ, tảo mộ | ✅ (trên web) | Lịch giỗ & sự kiện (lặp hằng năm, âm/dương lịch) |
| Nhắc qua **email** | ❌ chưa | Cần cấu hình SMTP |
| Phân công lo giỗ luân phiên | ✅ | Trường "Người / chi lo giỗ" (thành viên) và "Người / chi phụ trách" (sự kiện) |
| Văn khấn điền sẵn | ✅ | Nút "📜 Văn khấn" (sửa được, sao chép, in) |
| Xưng hô theo miền Bắc/Trung/Nam | ❌ đã bỏ (v2.8.0) theo yêu cầu | — |
| Hồ sơ: tên húy, tên tự, thụy hiệu, Hán Nôm, tiểu sử, nơi an táng | ✅ | Form thành viên |
| Thư viện tư liệu (ảnh, sắc phong, bằng khen, Hán Nôm, văn bia) | ✅ | Tư liệu |
| Tọa độ mộ + ảnh + nút chỉ đường | ✅ | Form (vị trí hiện tại / dán tọa độ) → panel "🧭 Chỉ đường" |
| Bảng tin, tộc ước, gia huấn, bảng vàng | ✅ | Bảng tin (4 chuyên mục) |
| Sổ quỹ họ (đóng góp, công đức, chi tiêu, tồn quỹ) | ✅ | Sổ quỹ (chỉ người đăng nhập xem) |
| Riêng tư / công khai, che thông tin người còn sống | ✅ | Quản trị → Cài đặt dòng họ |
| In sách / xuất PDF | ✅ | In gia phả → "In / Lưu PDF" |
| Phả đồ nhiều đời trên một màn hình | ✅ | Bộ chọn "Hiện N đời", vừa khung, zoom |
| Tạo gia phả: tên dòng họ, nguyên quán | ✅ | Cài đặt dòng họ |
| Đăng nhập Google / Facebook / Zalo | ❌ chưa | Cần đăng ký OAuth app với từng nền tảng |
| Link mời tự đăng ký | ❌ chưa | Hiện quản trị tạo tài khoản trực tiếp |
| Giao quyền quản lý **theo từng nhánh** | ❌ chưa | Hiện phân quyền theo vai trò toàn hệ thống |

## Hướng dẫn nhanh
1. **Cài đặt dòng họ** (Quản trị → Cài đặt): tên dòng họ, nguyên quán, lời giới thiệu, chế độ công khai/riêng tư.
2. **Nhập phả hệ**: Quản lý thành viên → + Thêm thành viên (từ thủy tổ, hoặc từ bản thân rồi thêm cha, ông).
   Trong trang sửa: "+ Thêm con" (tự điền cha & mẹ), "+ Thêm vợ/chồng".
3. **Ngày giỗ**: tích "Đã mất", nhập ngày giỗ âm lịch — hoặc nhập đủ ngày mất dương lịch rồi bấm "↺ Tính từ ngày mất".
4. **Mộ phần**: nơi an táng + tọa độ (đứng tại mộ bấm "📍 Vị trí hiện tại", hoặc dán tọa độ từ Google Maps).
5. **Tài khoản cho người thân** (Quản trị → Tài khoản): chọn vai trò (có thể gắn tài khoản với người trên phả đồ).
6. **Thành viên góp sức**: đăng nhập → sửa/thêm như bình thường → bấm "Gửi đề xuất" → quản trị duyệt ở "Duyệt đề xuất".
7. **Một ông nhiều bà** (hoặc tục huyền, tái giá): trong form của ông, chọn tất cả các bà ở ô "Vợ / Chồng", rồi sắp
   **vợ cả, vợ hai…** bằng nút ↑ ↓ và ghi chú (Vợ lẽ, Tục huyền, Đã ly hôn…). Khi thêm con, khai **cả cha lẫn mẹ**
   (bấm "+ Thêm con" sẽ hiện nút chọn nhanh "Con của ai?"). Trên phả đồ: các bà mang số ①②, con mang số của mẹ,
   đường nối của mỗi nhóm con đi xuống từ gạch nối với đúng bà đó.
8. **Sai sót?** Quản trị → Nhật ký thay đổi → "↺ Khôi phục".
9. **In sách**: In gia phả → In / Lưu PDF (chọn "Lưu dưới dạng PDF" trong hộp thoại in).
