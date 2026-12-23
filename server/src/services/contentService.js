/**
 * Nội dung dòng họ: bảng tin (posts), sổ quỹ (fund_transactions), sự kiện (events).
 * Ba loại này có cấu trúc CRUD giống nhau nên gom chung một file.
 */
import { db } from '../db/index.js';
import { badRequest, notFound } from '../utils/httpError.js';
import {
  daysInMonth,
  parseEnum,
  parseIntField,
  parseRequiredText,
  parseText,
  throwIfErrors,
  toBool,
} from '../utils/validate.js';
import { logAudit } from './auditService.js';

const personExists = db.prepare('SELECT 1 FROM persons WHERE id = ?');

/* =============================== POSTS =============================== */

export const POST_CATEGORIES = ['news', 'rule', 'teaching', 'honor'];
const POST_LABELS = { news: 'bảng tin', rule: 'tộc ước', teaching: 'gia huấn', honor: 'bảng vàng' };

const postStmt = {
  byId: db.prepare(`
    SELECT po.*, u.display_name, u.username, p.full_name AS person_name FROM posts po
    LEFT JOIN users u ON u.id = po.author_id
    LEFT JOIN persons p ON p.id = po.person_id WHERE po.id = ?`),
  insert: db.prepare('INSERT INTO posts (category, title, content, pinned, person_id, author_id) VALUES (?, ?, ?, ?, ?, ?)'),
  update: db.prepare(`UPDATE posts SET category = ?, title = ?, content = ?, pinned = ?, person_id = ?, updated_at = datetime('now') WHERE id = ?`),
  delete: db.prepare('DELETE FROM posts WHERE id = ?'),
};

const toPost = (r) =>
  r && {
    id: r.id,
    category: r.category,
    title: r.title,
    content: r.content,
    pinned: r.pinned === 1,
    personId: r.person_id,
    personName: r.person_name ?? null,
    author: r.display_name || r.username || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };

function parsePost(body = {}) {
  const errors = {};
  const out = {
    category: parseEnum(body.category, 'category', 'Chuyên mục', POST_CATEGORIES, errors, 'news'),
    title: parseRequiredText(body.title, 'title', 'Tiêu đề', 300, errors),
    content: parseText(body.content, 'content', 'Nội dung', 50000, errors),
    pinned: toBool(body.pinned),
    personId: parseIntField(body.personId, 'personId', 'Thành viên', 1, Number.MAX_SAFE_INTEGER, errors),
  };
  if (out.personId && !personExists.get(out.personId)) errors.personId = 'Thành viên không tồn tại';
  throwIfErrors(errors);
  return out;
}

export function listPosts({ category } = {}) {
  return db
    .prepare(`
      SELECT po.*, u.display_name, u.username, p.full_name AS person_name FROM posts po
      LEFT JOIN users u ON u.id = po.author_id
      LEFT JOIN persons p ON p.id = po.person_id
      ${category ? 'WHERE po.category = ?' : ''}
      ORDER BY po.pinned DESC, po.id DESC`)
    .all(...(category ? [category] : []))
    .map(toPost);
}

export function createPost(body, user) {
  const d = parsePost(body);
  const id = Number(postStmt.insert.run(d.category, d.title, d.content, d.pinned ? 1 : 0, d.personId, user?.id ?? null).lastInsertRowid);
  const post = toPost(postStmt.byId.get(id));
  logAudit({ user, action: 'create', entityType: 'post', entityId: id, summary: `Đăng ${POST_LABELS[d.category]} "${d.title}"`, after: post });
  return post;
}

export function updatePost(id, body, user) {
  const before = toPost(postStmt.byId.get(id));
  if (!before) throw notFound('Không tìm thấy bài viết');
  const d = parsePost(body);
  postStmt.update.run(d.category, d.title, d.content, d.pinned ? 1 : 0, d.personId, id);
  const after = toPost(postStmt.byId.get(id));
  logAudit({ user, action: 'update', entityType: 'post', entityId: id, summary: `Sửa ${POST_LABELS[d.category]} "${d.title}"`, before, after });
  return after;
}

export function deletePost(id, user) {
  const before = toPost(postStmt.byId.get(id));
  if (!before) throw notFound('Không tìm thấy bài viết');
  postStmt.delete.run(id);
  logAudit({ user, action: 'delete', entityType: 'post', entityId: id, summary: `Xoá ${POST_LABELS[before.category]} "${before.title}"`, before });
}

/* ================================ FUND =============================== */

const fundStmt = {
  byId: db.prepare('SELECT * FROM fund_transactions WHERE id = ?'),
  insert: db.prepare('INSERT INTO fund_transactions (type, amount, date, party, description, created_by) VALUES (?, ?, ?, ?, ?, ?)'),
  update: db.prepare(`UPDATE fund_transactions SET type = ?, amount = ?, date = ?, party = ?, description = ?, updated_at = datetime('now') WHERE id = ?`),
  delete: db.prepare('DELETE FROM fund_transactions WHERE id = ?'),
  totals: db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense
    FROM fund_transactions`),
};

const toFund = (r) =>
  r && { id: r.id, type: r.type, amount: r.amount, date: r.date, party: r.party, description: r.description, createdAt: r.created_at };

const vnd = (n) => `${Number(n).toLocaleString('vi-VN')} đ`;

function parseFund(body = {}) {
  const errors = {};
  const out = {
    type: parseEnum(body.type, 'type', 'Loại', ['income', 'expense'], errors, null),
    amount: parseIntField(body.amount, 'amount', 'Số tiền', 1, 1e13, errors),
    date: typeof body.date === 'string' ? body.date.trim() : '',
    party: parseText(body.party, 'party', 'Người nộp / nhận', 200, errors),
    description: parseText(body.description, 'description', 'Nội dung', 2000, errors),
  };
  if (!out.type) errors.type = 'Chọn thu hoặc chi';
  if (out.amount == null && !errors.amount) errors.amount = 'Số tiền là bắt buộc';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(out.date);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12 || Number(m[3]) < 1 || Number(m[3]) > daysInMonth(Number(m[2]), Number(m[1]))) {
    errors.date = 'Ngày không hợp lệ (YYYY-MM-DD)';
  }
  throwIfErrors(errors);
  return out;
}

export function listFund({ year } = {}) {
  const rows = db
    .prepare(`SELECT * FROM fund_transactions ${year ? "WHERE substr(date, 1, 4) = ?" : ''} ORDER BY date DESC, id DESC`)
    .all(...(year ? [String(year)] : []))
    .map(toFund);
  const t = fundStmt.totals.get();
  return { items: rows, totals: { income: t.income, expense: t.expense, balance: t.income - t.expense } };
}

export function createFund(body, user) {
  const d = parseFund(body);
  const id = Number(fundStmt.insert.run(d.type, d.amount, d.date, d.party, d.description, user?.id ?? null).lastInsertRowid);
  const item = toFund(fundStmt.byId.get(id));
  logAudit({ user, action: 'create', entityType: 'fund', entityId: id, summary: `${d.type === 'income' ? 'Thu' : 'Chi'} ${vnd(d.amount)}${d.party ? ` — ${d.party}` : ''}`, after: item });
  return item;
}

export function updateFund(id, body, user) {
  const before = toFund(fundStmt.byId.get(id));
  if (!before) throw notFound('Không tìm thấy khoản thu/chi');
  const d = parseFund(body);
  fundStmt.update.run(d.type, d.amount, d.date, d.party, d.description, id);
  const after = toFund(fundStmt.byId.get(id));
  logAudit({ user, action: 'update', entityType: 'fund', entityId: id, summary: `Sửa khoản ${d.type === 'income' ? 'thu' : 'chi'} ${vnd(d.amount)}`, before, after });
  return after;
}

export function deleteFund(id, user) {
  const before = toFund(fundStmt.byId.get(id));
  if (!before) throw notFound('Không tìm thấy khoản thu/chi');
  fundStmt.delete.run(id);
  logAudit({ user, action: 'delete', entityType: 'fund', entityId: id, summary: `Xoá khoản ${before.type === 'income' ? 'thu' : 'chi'} ${vnd(before.amount)}`, before });
}

/* =============================== EVENTS ============================== */

export const EVENT_TYPES = ['gio_to', 'hop_ho', 'tao_mo', 'other'];

const eventStmt = {
  all: db.prepare('SELECT * FROM events ORDER BY month, day, id'),
  byId: db.prepare('SELECT * FROM events WHERE id = ?'),
  insert: db.prepare(`
    INSERT INTO events (title, event_type, calendar, day, month, year, location, assignee, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  update: db.prepare(`
    UPDATE events SET title = ?, event_type = ?, calendar = ?, day = ?, month = ?, year = ?, location = ?,
      assignee = ?, description = ?, updated_at = datetime('now') WHERE id = ?`),
  delete: db.prepare('DELETE FROM events WHERE id = ?'),
};

const toEvent = (r) =>
  r && {
    id: r.id,
    title: r.title,
    eventType: r.event_type,
    calendar: r.calendar,
    day: r.day,
    month: r.month,
    year: r.year,
    location: r.location,
    assignee: r.assignee,
    description: r.description,
  };

function parseEvent(body = {}) {
  const errors = {};
  const calendar = parseEnum(body.calendar, 'calendar', 'Loại lịch', ['solar', 'lunar'], errors, 'lunar');
  const out = {
    title: parseRequiredText(body.title, 'title', 'Tên sự kiện', 200, errors),
    eventType: parseEnum(body.eventType, 'eventType', 'Loại sự kiện', EVENT_TYPES, errors, 'other'),
    calendar,
    day: parseIntField(body.day, 'day', 'Ngày', 1, calendar === 'lunar' ? 30 : 31, errors),
    month: parseIntField(body.month, 'month', 'Tháng', 1, 12, errors),
    year: parseIntField(body.year, 'year', 'Năm', 1, 9999, errors),
    location: parseText(body.location, 'location', 'Địa điểm', 300, errors),
    assignee: parseText(body.assignee, 'assignee', 'Người / chi phụ trách', 200, errors),
    description: parseText(body.description, 'description', 'Mô tả', 5000, errors),
  };
  if (out.day == null && !errors.day) errors.day = 'Ngày là bắt buộc';
  if (out.month == null && !errors.month) errors.month = 'Tháng là bắt buộc';
  if (calendar === 'solar' && out.day && out.month && out.day > daysInMonth(out.month, out.year)) {
    errors.day = `Tháng ${out.month} không có ngày ${out.day}`;
  }
  throwIfErrors(errors);
  return out;
}

const eventParams = (d) => [d.title, d.eventType, d.calendar, d.day, d.month, d.year, d.location, d.assignee, d.description];

export const listEvents = () => eventStmt.all.all().map(toEvent);

export function createEvent(body, user) {
  const d = parseEvent(body);
  const id = Number(eventStmt.insert.run(...eventParams(d)).lastInsertRowid);
  const ev = toEvent(eventStmt.byId.get(id));
  logAudit({ user, action: 'create', entityType: 'event', entityId: id, summary: `Thêm sự kiện "${d.title}"`, after: ev });
  return ev;
}

export function updateEvent(id, body, user) {
  const before = toEvent(eventStmt.byId.get(id));
  if (!before) throw notFound('Không tìm thấy sự kiện');
  const d = parseEvent(body);
  eventStmt.update.run(...eventParams(d), id);
  const after = toEvent(eventStmt.byId.get(id));
  logAudit({ user, action: 'update', entityType: 'event', entityId: id, summary: `Sửa sự kiện "${d.title}"`, before, after });
  return after;
}

export function deleteEvent(id, user) {
  const before = toEvent(eventStmt.byId.get(id));
  if (!before) throw notFound('Không tìm thấy sự kiện');
  eventStmt.delete.run(id);
  logAudit({ user, action: 'delete', entityType: 'event', entityId: id, summary: `Xoá sự kiện "${before.title}"`, before });
}

/* ============================ Backup helpers ========================= */

export function exportContent() {
  return {
    posts: db.prepare('SELECT * FROM posts ORDER BY id').all().map((r) => ({ ...toPost(r), personId: r.person_id })),
    fund: db.prepare('SELECT * FROM fund_transactions ORDER BY id').all().map(toFund),
    events: listEvents(),
  };
}

/** Ghi đè posts/fund/events từ file sao lưu (gọi trong transaction). Thiếu mục nào thì giữ nguyên mục đó. */
export function importContent({ posts, fund, events }) {
  if (Array.isArray(posts)) {
    db.exec("DELETE FROM posts; DELETE FROM sqlite_sequence WHERE name = 'posts';");
    const ins = db.prepare('INSERT INTO posts (id, category, title, content, pinned, person_id, created_at) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, datetime(\'now\')))');
    for (const p of posts) {
      if (!POST_CATEGORIES.includes(p.category) || !p.title) throw badRequest('Bài viết không hợp lệ trong file sao lưu');
      const pid = p.personId && personExists.get(p.personId) ? p.personId : null;
      ins.run(p.id, p.category, p.title, p.content ?? null, p.pinned ? 1 : 0, pid, p.createdAt ?? null);
    }
  }
  if (Array.isArray(fund)) {
    db.exec("DELETE FROM fund_transactions; DELETE FROM sqlite_sequence WHERE name = 'fund_transactions';");
    const ins = db.prepare('INSERT INTO fund_transactions (id, type, amount, date, party, description) VALUES (?, ?, ?, ?, ?, ?)');
    for (const f of fund) ins.run(f.id, f.type, f.amount, f.date, f.party ?? null, f.description ?? null);
  }
  if (Array.isArray(events)) {
    db.exec("DELETE FROM events; DELETE FROM sqlite_sequence WHERE name = 'events';");
    const ins = db.prepare(`
      INSERT INTO events (id, title, event_type, calendar, day, month, year, location, assignee, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const e of events) {
      ins.run(e.id, e.title, e.eventType ?? 'other', e.calendar ?? 'lunar', e.day, e.month, e.year ?? null, e.location ?? null, e.assignee ?? null, e.description ?? null);
    }
  }
}
