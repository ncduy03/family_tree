/**
 * Nội dung dòng họ: bảng tin (posts), sổ quỹ (fund_transactions), sự kiện (events).
 * Ba loại này có cấu trúc CRUD giống nhau nên gom chung một file.
 */
import { all, exec, get, run } from '../db/index.js';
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

const personExists = async (id) => !!(await get('SELECT 1 AS ok FROM persons WHERE id = ?', [id]));

/* =============================== POSTS =============================== */

export const POST_CATEGORIES = ['news', 'rule', 'teaching', 'honor'];
const POST_LABELS = { news: 'bảng tin', rule: 'tộc ước', teaching: 'gia huấn', honor: 'bảng vàng' };

const POST_SELECT = `
  SELECT po.*, u.display_name, u.username, p.full_name AS person_name FROM posts po
  LEFT JOIN users u ON u.id = po.author_id
  LEFT JOIN persons p ON p.id = po.person_id`;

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
const postById = async (id) => toPost(await get(`${POST_SELECT} WHERE po.id = ?`, [id]));

async function parsePost(body = {}) {
  const errors = {};
  const out = {
    category: parseEnum(body.category, 'category', 'Chuyên mục', POST_CATEGORIES, errors, 'news'),
    title: parseRequiredText(body.title, 'title', 'Tiêu đề', 300, errors),
    content: parseText(body.content, 'content', 'Nội dung', 50000, errors),
    pinned: toBool(body.pinned),
    personId: parseIntField(body.personId, 'personId', 'Thành viên', 1, Number.MAX_SAFE_INTEGER, errors),
  };
  if (out.personId && !(await personExists(out.personId))) errors.personId = 'Thành viên không tồn tại';
  throwIfErrors(errors);
  return out;
}

export async function listPosts({ category } = {}) {
  const rows = await all(`${POST_SELECT} ${category ? 'WHERE po.category = ?' : ''} ORDER BY po.pinned DESC, po.id DESC`, category ? [category] : []);
  return rows.map(toPost);
}

export async function createPost(body, user) {
  const d = await parsePost(body);
  const { lastInsertRowid: id } = await run('INSERT INTO posts (category, title, content, pinned, person_id, author_id) VALUES (?, ?, ?, ?, ?, ?)', [
    d.category,
    d.title,
    d.content,
    d.pinned ? 1 : 0,
    d.personId,
    user?.id ?? null,
  ]);
  const post = await postById(id);
  await logAudit({ user, action: 'create', entityType: 'post', entityId: id, summary: `Đăng ${POST_LABELS[d.category]} "${d.title}"`, after: post });
  return post;
}

export async function updatePost(id, body, user) {
  const before = await postById(id);
  if (!before) throw notFound('Không tìm thấy bài viết');
  const d = await parsePost(body);
  await run(`UPDATE posts SET category = ?, title = ?, content = ?, pinned = ?, person_id = ?, updated_at = datetime('now') WHERE id = ?`, [
    d.category,
    d.title,
    d.content,
    d.pinned ? 1 : 0,
    d.personId,
    id,
  ]);
  const after = await postById(id);
  await logAudit({ user, action: 'update', entityType: 'post', entityId: id, summary: `Sửa ${POST_LABELS[d.category]} "${d.title}"`, before, after });
  return after;
}

export async function deletePost(id, user) {
  const before = await postById(id);
  if (!before) throw notFound('Không tìm thấy bài viết');
  await run('DELETE FROM posts WHERE id = ?', [id]);
  await logAudit({ user, action: 'delete', entityType: 'post', entityId: id, summary: `Xoá ${POST_LABELS[before.category]} "${before.title}"`, before });
}

/* ================================ FUND =============================== */

const toFund = (r) =>
  r && { id: r.id, type: r.type, amount: r.amount, date: r.date, party: r.party, description: r.description, createdAt: r.created_at };
const fundById = async (id) => toFund(await get('SELECT * FROM fund_transactions WHERE id = ?', [id]));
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

export async function listFund({ year } = {}) {
  const rows = await all(
    `SELECT * FROM fund_transactions ${year ? 'WHERE substr(date, 1, 4) = ?' : ''} ORDER BY date DESC, id DESC`,
    year ? [String(year)] : [],
  );
  const t = await get(`
    SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense
    FROM fund_transactions`);
  return { items: rows.map(toFund), totals: { income: t.income, expense: t.expense, balance: t.income - t.expense } };
}

export async function createFund(body, user) {
  const d = parseFund(body);
  const { lastInsertRowid: id } = await run(
    'INSERT INTO fund_transactions (type, amount, date, party, description, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    [d.type, d.amount, d.date, d.party, d.description, user?.id ?? null],
  );
  const item = await fundById(id);
  await logAudit({ user, action: 'create', entityType: 'fund', entityId: id, summary: `${d.type === 'income' ? 'Thu' : 'Chi'} ${vnd(d.amount)}${d.party ? ` — ${d.party}` : ''}`, after: item });
  return item;
}

export async function updateFund(id, body, user) {
  const before = await fundById(id);
  if (!before) throw notFound('Không tìm thấy khoản thu/chi');
  const d = parseFund(body);
  await run(
    `UPDATE fund_transactions SET type = ?, amount = ?, date = ?, party = ?, description = ?, updated_at = datetime('now') WHERE id = ?`,
    [d.type, d.amount, d.date, d.party, d.description, id],
  );
  const after = await fundById(id);
  await logAudit({ user, action: 'update', entityType: 'fund', entityId: id, summary: `Sửa khoản ${d.type === 'income' ? 'thu' : 'chi'} ${vnd(d.amount)}`, before, after });
  return after;
}

export async function deleteFund(id, user) {
  const before = await fundById(id);
  if (!before) throw notFound('Không tìm thấy khoản thu/chi');
  await run('DELETE FROM fund_transactions WHERE id = ?', [id]);
  await logAudit({ user, action: 'delete', entityType: 'fund', entityId: id, summary: `Xoá khoản ${before.type === 'income' ? 'thu' : 'chi'} ${vnd(before.amount)}`, before });
}

/* =============================== EVENTS ============================== */

export const EVENT_TYPES = ['gio_to', 'hop_ho', 'tao_mo', 'other'];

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
const eventById = async (id) => toEvent(await get('SELECT * FROM events WHERE id = ?', [id]));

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

export const listEvents = async () => (await all('SELECT * FROM events ORDER BY month, day, id')).map(toEvent);

export async function createEvent(body, user) {
  const d = parseEvent(body);
  const { lastInsertRowid: id } = await run(
    `INSERT INTO events (title, event_type, calendar, day, month, year, location, assignee, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    eventParams(d),
  );
  const ev = await eventById(id);
  await logAudit({ user, action: 'create', entityType: 'event', entityId: id, summary: `Thêm sự kiện "${d.title}"`, after: ev });
  return ev;
}

export async function updateEvent(id, body, user) {
  const before = await eventById(id);
  if (!before) throw notFound('Không tìm thấy sự kiện');
  const d = parseEvent(body);
  await run(
    `UPDATE events SET title = ?, event_type = ?, calendar = ?, day = ?, month = ?, year = ?, location = ?,
       assignee = ?, description = ?, updated_at = datetime('now') WHERE id = ?`,
    [...eventParams(d), id],
  );
  const after = await eventById(id);
  await logAudit({ user, action: 'update', entityType: 'event', entityId: id, summary: `Sửa sự kiện "${d.title}"`, before, after });
  return after;
}

export async function deleteEvent(id, user) {
  const before = await eventById(id);
  if (!before) throw notFound('Không tìm thấy sự kiện');
  await run('DELETE FROM events WHERE id = ?', [id]);
  await logAudit({ user, action: 'delete', entityType: 'event', entityId: id, summary: `Xoá sự kiện "${before.title}"`, before });
}

/* ============================ Backup helpers ========================= */

export async function exportContent() {
  return {
    posts: (await all('SELECT * FROM posts ORDER BY id')).map((r) => ({ ...toPost(r), personId: r.person_id })),
    fund: (await all('SELECT * FROM fund_transactions ORDER BY id')).map(toFund),
    events: await listEvents(),
  };
}

/** Ghi đè posts/fund/events từ file sao lưu (gọi trong transaction). Thiếu mục nào thì giữ nguyên mục đó. */
export async function importContent({ posts, fund, events }) {
  if (Array.isArray(posts)) {
    await exec("DELETE FROM posts; DELETE FROM sqlite_sequence WHERE name = 'posts';");
    for (const p of posts) {
      if (!POST_CATEGORIES.includes(p.category) || !p.title) throw badRequest('Bài viết không hợp lệ trong file sao lưu');
      const pid = p.personId && (await personExists(p.personId)) ? p.personId : null;
      await run(
        "INSERT INTO posts (id, category, title, content, pinned, person_id, created_at) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))",
        [p.id, p.category, p.title, p.content ?? null, p.pinned ? 1 : 0, pid, p.createdAt ?? null],
      );
    }
  }
  if (Array.isArray(fund)) {
    await exec("DELETE FROM fund_transactions; DELETE FROM sqlite_sequence WHERE name = 'fund_transactions';");
    for (const f of fund) {
      await run('INSERT INTO fund_transactions (id, type, amount, date, party, description) VALUES (?, ?, ?, ?, ?, ?)', [
        f.id,
        f.type,
        f.amount,
        f.date,
        f.party ?? null,
        f.description ?? null,
      ]);
    }
  }
  if (Array.isArray(events)) {
    await exec("DELETE FROM events; DELETE FROM sqlite_sequence WHERE name = 'events';");
    for (const e of events) {
      await run(
        `INSERT INTO events (id, title, event_type, calendar, day, month, year, location, assignee, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [e.id, e.title, e.eventType ?? 'other', e.calendar ?? 'lunar', e.day, e.month, e.year ?? null, e.location ?? null, e.assignee ?? null, e.description ?? null],
      );
    }
  }
}
