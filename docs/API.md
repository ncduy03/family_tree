# REST API

Base URL: `/api`. Body/response JSON (trừ upload tư liệu). Lỗi luôn có dạng:
```json
{ "error": "Thông báo tiếng Việt", "details": { "fullName": "Họ và tên là bắt buộc" }, "code": "PRIVATE" }
```
Ký hiệu quyền: 👁 = xem (công khai, hoặc cần đăng nhập nếu `visibility=private` → 401 `code: PRIVATE`) ·
🔑 = đăng nhập bất kỳ · ✏️ = admin/editor · 👑 = admin.
Token: header `Authorization: Bearer <JWT>`; riêng file tư liệu nhận thêm `?token=` (để dùng trong `<img src>`).

## Auth & tài khoản cá nhân
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/auth/login` | — | `{ username, password }` → `{ token, user }`. Sai → 401; quá 10 lần/15 phút/IP → 429 |
| GET | `/auth/me` | 🔑 | `{ user }` |
| POST | `/auth/password` | 🔑 | `{ currentPassword, newPassword }` (≥ 6 ký tự) |
| PUT | `/auth/me/person` | 🔑 | `{ personId \| null }` — "tôi là ai" trên phả đồ → `{ user }` |

`User` = `{ id, username, displayName, role: 'admin'|'editor'|'member', personId, personName, createdAt }`.

## Cài đặt
| GET | `/settings` | — | `{ data: { clanName, origin, intro, visibility: 'public'|'private', hideLivingDetails } }` |
|---|---|---|---|
| PUT | `/admin/settings` | 👑 | Gửi các trường cần đổi |

## Object `Person`
```jsonc
{
  "id": 1,
  "fullName": "Nguyễn Văn Phúc",        // BẮT BUỘC, 1–200 ký tự
  "gender": "male",                     // male | female | other | null
  "aliasName": "Cụ Cả",                 // tên húy / thường gọi
  "courtesyName": null, "posthumousName": null, "hanNomName": "阮文福",
  "birthDay": 12, "birthMonth": 3, "birthYear": 1920,      // mỗi phần đều có thể null
  "isDeceased": true,
  "deathDay": null, "deathMonth": null, "deathYear": 1995, // null hết nếu isDeceased=false
  "deathLunarDay": 8, "deathLunarMonth": 2, "deathLunarLeap": false, // ngày giỗ âm lịch (phải có cả ngày & tháng)
  "memorialHost": "Chi trưởng",         // người/chi lo giỗ
  "burialPlace": "Nghĩa trang ...", "burialLat": 20.2667, "burialLng": 106.2333, // phải có cả lat & lng
  "siblingOrder": 1,                    // thứ tự con (1–100)
  "hometown": "Nam Định", "occupation": "Nhà nho",
  "phone": null, "email": null,         // ẩn với khách
  "avatarMediaId": 5,                   // id tư liệu làm ảnh đại diện
  "notes": "Tiểu sử...",                // ≤ 10000 ký tự
  "createdAt": "...", "updatedAt": "..."
}
```
Các trường giỗ/mộ chỉ lưu khi `isDeceased = true`. **Khách chưa đăng nhập**: `phone`, `email` = null; nếu `hideLivingDetails` thì người còn sống có `birthDay`, `birthMonth`, `notes` = null.

## Thành viên & cây
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/persons?q=&gender=` | 👁 | Danh sách + `parents`, `spouses` (PersonSummary), `childCount`. `q` tìm không dấu theo tên & tên thường gọi |
| GET | `/persons/:id` | 👁 | Chi tiết + `parents`, `spouses`, `children` |
| POST | `/persons` | ✏️ | Tạo. Body = các trường Person + tuỳ chọn `parentIds`, `spouseIds`, `childIds` |
| PUT | `/persons/:id` | ✏️ | Cập nhật toàn bộ trường; quan hệ: không gửi = giữ nguyên, `[]` = xoá hết |
| DELETE | `/persons/:id` | ✏️ | 204, xoá cả quan hệ (có thể khôi phục qua nhật ký) |
| GET | `/tree` | 👁 | `{ persons, marriages: [{person1Id, person2Id}], parentChild: [{parentId, childId}] }` |

Lỗi quan hệ (400): > 2 cha/mẹ, tự liên kết, id không tồn tại, trùng vai trò, vòng lặp tổ tiên.

**Nhiều vợ/chồng**: thứ tự trong `spouseIds` = thứ tự hôn nhân (vợ cả, vợ hai…) khi gửi ≥ 2 người; gửi 1 người thì giữ thứ tự đã lưu.
`spouseNotes: { "<spouseId>": "Tục huyền" }` đặt ghi chú (chuỗi rỗng = xoá; không gửi id đó = giữ nguyên).
Chi tiết `GET /persons/:id` → mỗi phần tử `spouses` có thêm `marriageOrdinal`, `marriageNote` và đã sắp theo thứ tự hôn nhân.
`GET /tree` → `marriages: [{ person1Id, person2Id, ordinal, note }]`.

## Đề xuất thay đổi
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/proposals?status=pending\|approved\|rejected` | 🔑 | Admin thấy tất cả, người khác chỉ thấy của mình. Mỗi mục có `current` (chi tiết người hiện tại) để so sánh |
| GET | `/proposals/pending-count` | 🔑 | `{ data: { count } }` |
| POST | `/proposals` | 🔑 | `{ action: 'create'\|'update'\|'delete', personId?, data?, note? }` — `data` như body POST/PUT persons (được kiểm tra ngay) |
| POST | `/proposals/:id/approve` | 👑 | `{ reviewNote? }` → áp dụng thay đổi (ghi nhật ký "duyệt đề xuất #id") |
| POST | `/proposals/:id/reject` | 👑 | `{ reviewNote? }` |
| DELETE | `/proposals/:id` | 🔑 | Người gửi huỷ đề xuất đang chờ |

## Tư liệu
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/media?personId=&category=` | 👁 | `{ data: Media[] }` |
| GET | `/media/:id/file` | 👁 | Nội dung file |
| POST | `/media?personId=&title=&description=&category=&setAsAvatar=1` | ✏️ | **Body = nội dung file thô**, `Content-Type` = `image/jpeg\|png\|webp\|gif` hoặc `application/pdf`, ≤ `MAX_UPLOAD_MB` (15) |
| PUT | `/media/:id` | ✏️ | `{ personId, title, description, category }` |
| DELETE | `/media/:id` | ✏️ | Xoá file + bỏ làm ảnh đại diện |
`category`: `portrait | document | decree | genealogy | tomb | other`.

## Bảng tin
| GET | `/posts?category=news\|rule\|teaching\|honor` | 👁 | Ghim lên đầu |
|---|---|---|---|
| POST / PUT / DELETE | `/posts`, `/posts/:id` | ✏️ | `{ category, title*, content, pinned, personId }` |

## Sổ quỹ
| GET | `/fund?year=` | 🔑 | `{ data: { items, totals: { income, expense, balance } } }` (totals = toàn bộ) |
|---|---|---|---|
| POST / PUT / DELETE | `/fund`, `/fund/:id` | ✏️ | `{ type: 'income'\|'expense', amount (VND, > 0), date: 'YYYY-MM-DD', party, description }` |

## Sự kiện dòng họ
| GET | `/events` | 👁 | |
|---|---|---|---|
| POST / PUT / DELETE | `/events`, `/events/:id` | ✏️ | `{ title*, eventType: gio_to\|hop_ho\|tao_mo\|other, calendar: lunar\|solar, day*, month*, year? (null = hằng năm), location, assignee, description }` |

Ngày giỗ của từng người **không** lưu ở đây — client tự tính từ trường `deathLunar*` (hoặc ngày mất dương lịch).

## Quản trị (👑)
| Method | Path | Mô tả |
|---|---|---|
| GET | `/admin/export` | File sao lưu v2: `{ app, version: 2, exportedAt, settings, persons, marriages, parentChild, posts, fund, events }` (không gồm tài khoản, file ảnh) |
| POST | `/admin/import` | Body = file export (v1 hoặc v2). **Thay thế** dữ liệu tương ứng |
| GET / POST | `/admin/users` | Danh sách / tạo `{ username*, password*, displayName, role, personId }` |
| PUT / DELETE | `/admin/users/:id` | Sửa (password trống = giữ) / xoá. Luôn phải còn ≥ 1 admin, không tự xoá mình |
| GET | `/admin/audit?entityType=&entityId=&limit=&offset=` | `{ data: { total, items: [{ id, username, action, entityType, entityId, summary, before, after, createdAt }] } }` |
| POST | `/admin/audit/:id/restore` | Chỉ với `entityType=person`: mục `create` → xoá người đó; mục khác → đưa về snapshot `before` (tạo lại nếu đã xoá) |

## Khác
`GET /health` → `{ ok: true }`
