-- 001_init: tạo bảng thành viên, hôn nhân, cha mẹ - con cái.

CREATE TABLE persons (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name     TEXT    NOT NULL CHECK (length(trim(full_name)) > 0),
  gender        TEXT    CHECK (gender IN ('male', 'female', 'other')),
  birth_day     INTEGER CHECK (birth_day BETWEEN 1 AND 31),
  birth_month   INTEGER CHECK (birth_month BETWEEN 1 AND 12),
  birth_year    INTEGER CHECK (birth_year BETWEEN 1 AND 9999),
  is_deceased   INTEGER NOT NULL DEFAULT 0 CHECK (is_deceased IN (0, 1)),
  death_day     INTEGER CHECK (death_day BETWEEN 1 AND 31),
  death_month   INTEGER CHECK (death_month BETWEEN 1 AND 12),
  death_year    INTEGER CHECK (death_year BETWEEN 1 AND 9999),
  sibling_order INTEGER CHECK (sibling_order >= 1),
  notes         TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_persons_full_name ON persons (full_name);

-- Quan hệ vợ chồng (vô hướng). Luôn lưu person1_id < person2_id để tránh trùng cặp.
CREATE TABLE marriages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  person1_id INTEGER NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  person2_id INTEGER NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (person1_id < person2_id),
  UNIQUE (person1_id, person2_id)
);

CREATE INDEX idx_marriages_person2 ON marriages (person2_id);

-- Quan hệ cha/mẹ -> con (có hướng). Mỗi người tối đa 2 cha mẹ (kiểm tra ở tầng service).
CREATE TABLE parent_child (
  parent_id  INTEGER NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  child_id   INTEGER NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (parent_id, child_id),
  CHECK (parent_id <> child_id)
);

CREATE INDEX idx_parent_child_child ON parent_child (child_id);
