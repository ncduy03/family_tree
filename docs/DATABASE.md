# Cơ sở dữ liệu

SQLite, file mặc định `server/data/family_tree.db` (`DB_PATH`). File tư liệu ở `server/uploads/` (`UPLOADS_DIR`).
Truy cập qua `@libsql/client` (async) — file SQLite local, hoặc **Turso** khi có `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (xem docs/DEPLOY.md).
Không dựa vào ON DELETE CASCADE (Turso có thể tắt foreign_keys): xoá thành viên tự dọn quan hệ & tham chiếu trong `personService.deletePersonRows`.
`transaction(fn)` trong `db/index.js` hỗ trợ lồng nhau (SAVEPOINT).

## Sơ đồ
```
persons 1──* parent_child *──1 persons      (parent_id → child_id)
persons 1──* marriages    *──1 persons      (person1_id < person2_id)
persons 1──* media        (person_id, SET NULL)      persons.avatar_media_id → media.id (không FK cứng)
users   *──1 persons      (person_id "tôi là ai", SET NULL)
users   1──* proposals · posts · fund_transactions · media (người tạo, SET NULL)
audit_logs (độc lập, lưu snapshot JSON) · events · settings (key/value)
```

## `persons`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| id | INTEGER PK | |
| full_name | TEXT NOT NULL | **duy nhất trường bắt buộc** |
| gender | TEXT | male / female / other |
| alias_name, courtesy_name, posthumous_name, han_nom_name | TEXT | tên húy/thường gọi, tên tự, thụy hiệu, Hán Nôm |
| birth_day, birth_month, birth_year | INTEGER | từng phần nullable |
| is_deceased | INTEGER 0/1 | |
| death_day, death_month, death_year | INTEGER | dương lịch |
| death_lunar_day (1–30), death_lunar_month (1–12), death_lunar_leap (0/1) | INTEGER | ngày giỗ âm lịch |
| memorial_host | TEXT | người / chi lo giỗ |
| burial_place, burial_lat, burial_lng | TEXT, REAL, REAL | mộ phần |
| sibling_order | INTEGER ≥ 1 | thứ tự con — dùng sắp xếp & xác định vai anh/em |
| hometown, occupation, phone, email | TEXT | phone/email ẩn với khách |
| avatar_media_id | INTEGER | id trong `media` |
| notes | TEXT | tiểu sử / ghi chú |
| created_at, updated_at | TEXT | UTC |

## `marriages`, `parent_child`
- `marriages(id, person1_id, person2_id, ordinal, note)` — CASCADE, `CHECK (person1_id < person2_id)`, UNIQUE cặp. Một người có thể nhiều vợ/chồng.
  `ordinal` = thứ tự hôn nhân của người có nhiều vợ/chồng (1 = vợ cả / chồng thứ nhất, NULL = chưa xác định);
  `note` = ghi chú ("Vợ lẽ", "Tục huyền", "Tái giá", "Đã ly hôn"...). Thứ tự chỉ được ghi khi người đang sửa có ≥ 2 vợ/chồng.
- `parent_child(parent_id, child_id)` — PK kép, CASCADE, `CHECK (parent_id <> child_id)`. Tối đa 2 cha/mẹ & không vòng lặp: kiểm tra ở service.

## `users`
`id, username (UNIQUE NOCASE), password_hash ('scrypt$salt$hash'), display_name, role (admin|editor|member), person_id, created_at, updated_at`.
Khi bảng trống, server tạo admin từ `.env`.

## `proposals`
`id, user_id, action (create|update|delete), person_id, payload (JSON body), note, status (pending|approved|rejected), reviewed_by, reviewed_at, review_note, created_at`.

## `audit_logs`
`id, user_id, username, action, entity_type (person|post|fund|event|media|user|settings|backup), entity_id, summary, before_json, after_json, created_at`.
Với `person`, snapshot = `{ person, parentIds, spouseIds, childIds }` → dùng để khôi phục.

## `media`
`id, person_id, title, description, category (portrait|document|decree|tomb|genealogy|other), file_name (trong uploads/), mime_type, size, uploaded_by, created_at`.

## `posts`
`id, category (news|rule|teaching|honor), title, content, pinned, person_id (bảng vàng), author_id, created_at, updated_at`.

## `fund_transactions`
`id, type (income|expense), amount (INTEGER VND > 0), date (YYYY-MM-DD), party, description, created_by, created_at, updated_at`.

## `events`
`id, title, event_type (gio_to|hop_ho|tao_mo|other), calendar (lunar|solar), day, month, year (NULL = hằng năm), location, assignee, description, created_at, updated_at`.

## `settings`
Key/value: `clanName`, `origin`, `intro`, `visibility` (public|private), `hideLivingDetails` ('1'/'0'). Mặc định trong `settingsService.js`.

## Migration
- `server/src/db/migrations/NNN_mo_ta.sql`, chạy theo thứ tự khi khởi động (hàm `ready()`); phiên bản đã chạy lưu ở bảng `schema_migrations` (DB cũ dùng `PRAGMA user_version` được chuyển tự động).
- **Không sửa file đã chạy** — thêm file mới.

| Version | File | Nội dung |
|---|---|---|
| 1 | `001_init.sql` | `persons`, `marriages`, `parent_child` |
| 3 | `003_marriage_order.sql` | `marriages.ordinal`, `marriages.note` (một người nhiều vợ/chồng) |
| 2 | `002_features.sql` | Cột hồ sơ mở rộng/giỗ/mộ/ảnh cho `persons`; bảng `users`, `proposals`, `audit_logs`, `media`, `posts`, `fund_transactions`, `events`, `settings` |

## Sao lưu
- Đầy đủ nhất: copy `server/data/` (cả `-wal`, `-shm`) + `server/uploads/`.
- JSON: Quản trị → Sao lưu (không gồm tài khoản & file ảnh).
