-- 002_features: hồ sơ mở rộng, ngày giỗ âm lịch, mộ phần, tài khoản & phân quyền,
-- đề xuất/duyệt, nhật ký, tư liệu, bảng tin, sổ quỹ, sự kiện, cài đặt.

-- ---------- Hồ sơ mở rộng ----------
ALTER TABLE persons ADD COLUMN alias_name TEXT;         -- tên húy / tên thường gọi
ALTER TABLE persons ADD COLUMN courtesy_name TEXT;      -- tên tự
ALTER TABLE persons ADD COLUMN posthumous_name TEXT;    -- thụy hiệu
ALTER TABLE persons ADD COLUMN han_nom_name TEXT;       -- tên chữ Hán Nôm
ALTER TABLE persons ADD COLUMN hometown TEXT;           -- quê quán / nơi sinh
ALTER TABLE persons ADD COLUMN occupation TEXT;         -- nghề nghiệp / học vị / chức vụ
ALTER TABLE persons ADD COLUMN phone TEXT;              -- chỉ người đăng nhập mới thấy
ALTER TABLE persons ADD COLUMN email TEXT;              -- chỉ người đăng nhập mới thấy
ALTER TABLE persons ADD COLUMN death_lunar_day INTEGER CHECK (death_lunar_day BETWEEN 1 AND 30);
ALTER TABLE persons ADD COLUMN death_lunar_month INTEGER CHECK (death_lunar_month BETWEEN 1 AND 12);
ALTER TABLE persons ADD COLUMN death_lunar_leap INTEGER NOT NULL DEFAULT 0;
ALTER TABLE persons ADD COLUMN memorial_host TEXT;      -- người / chi phụ trách lo giỗ
ALTER TABLE persons ADD COLUMN burial_place TEXT;       -- nơi an táng
ALTER TABLE persons ADD COLUMN burial_lat REAL;
ALTER TABLE persons ADD COLUMN burial_lng REAL;
ALTER TABLE persons ADD COLUMN avatar_media_id INTEGER; -- id trong bảng media (không FK cứng để tránh lỗi khi khôi phục)

-- ---------- Tài khoản ----------
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  display_name  TEXT,
  role          TEXT    NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'editor', 'member')),
  person_id     INTEGER REFERENCES persons (id) ON DELETE SET NULL, -- "tôi là ai" trên phả đồ
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ---------- Đề xuất thay đổi (thành viên gửi, quản trị duyệt) ----------
CREATE TABLE proposals (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users (id) ON DELETE SET NULL,
  action      TEXT    NOT NULL CHECK (action IN ('create', 'update', 'delete')),
  person_id   INTEGER,
  payload     TEXT,            -- JSON body như POST/PUT /persons
  note        TEXT,
  status      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by INTEGER REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at TEXT,
  review_note TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_proposals_status ON proposals (status);

-- ---------- Nhật ký thay đổi ----------
CREATE TABLE audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER,
  username    TEXT,
  action      TEXT    NOT NULL,   -- create | update | delete | restore | import ...
  entity_type TEXT    NOT NULL,   -- person | post | fund | event | settings | user | media
  entity_id   INTEGER,
  summary     TEXT,
  before_json TEXT,
  after_json  TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_entity ON audit_logs (entity_type, entity_id);

-- ---------- Thư viện tư liệu ----------
CREATE TABLE media (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id   INTEGER REFERENCES persons (id) ON DELETE SET NULL,
  title       TEXT,
  description TEXT,
  category    TEXT    NOT NULL DEFAULT 'other'
              CHECK (category IN ('portrait', 'document', 'decree', 'tomb', 'genealogy', 'other')),
  file_name   TEXT    NOT NULL,   -- tên file lưu trong server/uploads
  mime_type   TEXT    NOT NULL,
  size        INTEGER NOT NULL,
  uploaded_by INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_media_person ON media (person_id);

-- ---------- Bảng tin / tộc ước / gia huấn / bảng vàng ----------
CREATE TABLE posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  category   TEXT    NOT NULL CHECK (category IN ('news', 'rule', 'teaching', 'honor')),
  title      TEXT    NOT NULL,
  content    TEXT,
  pinned     INTEGER NOT NULL DEFAULT 0,
  person_id  INTEGER REFERENCES persons (id) ON DELETE SET NULL, -- dùng cho bảng vàng
  author_id  INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ---------- Sổ quỹ họ ----------
CREATE TABLE fund_transactions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT    NOT NULL CHECK (type IN ('income', 'expense')),
  amount      INTEGER NOT NULL CHECK (amount > 0),   -- VND
  date        TEXT    NOT NULL,                      -- YYYY-MM-DD
  party       TEXT,                                  -- người đóng góp / người nhận
  description TEXT,
  created_by  INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_fund_date ON fund_transactions (date);

-- ---------- Sự kiện dòng họ (giỗ tổ, họp họ, tảo mộ...) ----------
CREATE TABLE events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT    NOT NULL,
  event_type  TEXT    NOT NULL DEFAULT 'other' CHECK (event_type IN ('gio_to', 'hop_ho', 'tao_mo', 'other')),
  calendar    TEXT    NOT NULL DEFAULT 'lunar' CHECK (calendar IN ('solar', 'lunar')),
  day         INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31),
  month       INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  year        INTEGER,               -- NULL = lặp lại hằng năm
  location    TEXT,
  assignee    TEXT,                  -- người / chi phụ trách
  description TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ---------- Cài đặt chung (key/value) ----------
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
