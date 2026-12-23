import crypto from 'node:crypto';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { isBlank, parseEnum, parseIntField, parseText, throwIfErrors } from '../utils/validate.js';
import { logAudit } from './auditService.js';

export const ROLES = ['admin', 'editor', 'member'];
export const ROLE_LABELS = { admin: 'Quản trị', editor: 'Biên tập', member: 'Thành viên' };

/* ------------------------- Mật khẩu (scrypt) ------------------------- */

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const [algo, salt, hash] = String(stored).split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

/* ------------------------------ Queries ----------------------------- */

const stmt = {
  all: db.prepare(`
    SELECT u.*, p.full_name AS person_name FROM users u
    LEFT JOIN persons p ON p.id = u.person_id ORDER BY u.id`),
  byId: db.prepare(`
    SELECT u.*, p.full_name AS person_name FROM users u
    LEFT JOIN persons p ON p.id = u.person_id WHERE u.id = ?`),
  byUsername: db.prepare('SELECT * FROM users WHERE username = ?'),
  count: db.prepare('SELECT COUNT(*) AS n FROM users'),
  countAdmins: db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'"),
  insert: db.prepare('INSERT INTO users (username, password_hash, display_name, role, person_id) VALUES (?, ?, ?, ?, ?)'),
  update: db.prepare(`UPDATE users SET display_name = ?, role = ?, person_id = ?, updated_at = datetime('now') WHERE id = ?`),
  setPassword: db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`),
  delete: db.prepare('DELETE FROM users WHERE id = ?'),
  personExists: db.prepare('SELECT 1 FROM persons WHERE id = ?'),
};

/** Dạng trả về API (không bao giờ có password_hash). */
export function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    personId: row.person_id,
    personName: row.person_name ?? null,
    createdAt: row.created_at,
  };
}

export const listUsers = () => stmt.all.all().map(toUser);
export const getUser = (id) => toUser(stmt.byId.get(id));

export function findUserForLogin(username, password) {
  const row = stmt.byUsername.get(String(username ?? '').trim());
  if (!row || !verifyPassword(password ?? '', row.password_hash)) return null;
  return getUser(row.id);
}

/** Tạo tài khoản quản trị đầu tiên từ .env nếu bảng users đang trống. */
export function ensureBootstrapAdmin() {
  if (stmt.count.get().n > 0) return;
  stmt.insert.run(config.adminUsername, hashPassword(config.adminPassword), 'Quản trị viên', 'admin', null);
  console.log(`[auth] Đã tạo tài khoản quản trị "${config.adminUsername}" từ cấu hình .env`);
}

/* ------------------------------ Validate ---------------------------- */

function parseUserInput(body = {}, { creating }) {
  const errors = {};
  const out = {};
  if (creating) {
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(username)) {
      errors.username = 'Tên đăng nhập 3–50 ký tự, chỉ gồm chữ không dấu, số, dấu . _ -';
    }
    out.username = username;
  }
  if (creating || !isBlank(body.password)) {
    const pw = String(body.password ?? '');
    if (pw.length < 6) errors.password = 'Mật khẩu tối thiểu 6 ký tự';
    out.password = pw;
  }
  out.displayName = parseText(body.displayName, 'displayName', 'Tên hiển thị', 100, errors);
  out.role = parseEnum(body.role, 'role', 'Vai trò', ROLES, errors, 'member');
  out.personId = parseIntField(body.personId, 'personId', 'Thành viên', 1, Number.MAX_SAFE_INTEGER, errors);
  if (out.personId && !stmt.personExists.get(out.personId)) errors.personId = 'Thành viên không tồn tại';
  throwIfErrors(errors);
  return out;
}

/* ------------------------------- Write ------------------------------ */

export function createUser(body, actor) {
  const data = parseUserInput(body, { creating: true });
  if (stmt.byUsername.get(data.username)) throw badRequest('Tên đăng nhập đã tồn tại', { username: 'Đã tồn tại' });
  const id = Number(
    stmt.insert.run(data.username, hashPassword(data.password), data.displayName, data.role, data.personId).lastInsertRowid,
  );
  const user = getUser(id);
  logAudit({ user: actor, action: 'create', entityType: 'user', entityId: id, summary: `Tạo tài khoản "${user.username}" (${ROLE_LABELS[user.role]})`, after: user });
  return user;
}

export function updateUser(id, body, actor) {
  const before = getUser(id);
  if (!before) throw notFound('Không tìm thấy tài khoản');
  const data = parseUserInput(body, { creating: false });
  if (before.role === 'admin' && data.role !== 'admin' && stmt.countAdmins.get().n <= 1) {
    throw badRequest('Phải còn ít nhất 1 tài khoản quản trị');
  }
  stmt.update.run(data.displayName, data.role, data.personId, id);
  if (data.password) stmt.setPassword.run(hashPassword(data.password), id);
  const after = getUser(id);
  logAudit({ user: actor, action: 'update', entityType: 'user', entityId: id, summary: `Sửa tài khoản "${after.username}"${data.password ? ' (đổi mật khẩu)' : ''}`, before, after });
  return after;
}

export function deleteUser(id, actor) {
  const before = getUser(id);
  if (!before) throw notFound('Không tìm thấy tài khoản');
  if (actor?.id === id) throw badRequest('Không thể tự xoá tài khoản của mình');
  if (before.role === 'admin' && stmt.countAdmins.get().n <= 1) throw badRequest('Phải còn ít nhất 1 tài khoản quản trị');
  stmt.delete.run(id);
  logAudit({ user: actor, action: 'delete', entityType: 'user', entityId: id, summary: `Xoá tài khoản "${before.username}"`, before });
}

export function changeOwnPassword(userId, currentPassword, newPassword) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!row) throw notFound('Không tìm thấy tài khoản');
  if (!verifyPassword(currentPassword ?? '', row.password_hash)) {
    throw badRequest('Mật khẩu hiện tại không đúng', { currentPassword: 'Không đúng' });
  }
  if (String(newPassword ?? '').length < 6) throw badRequest('Mật khẩu mới tối thiểu 6 ký tự', { newPassword: 'Tối thiểu 6 ký tự' });
  stmt.setPassword.run(hashPassword(newPassword), userId);
}

/** Thành viên tự chọn "tôi là ai" trên phả đồ. */
export function setOwnPerson(userId, personId) {
  if (personId != null && !stmt.personExists.get(personId)) throw badRequest('Thành viên không tồn tại');
  db.prepare(`UPDATE users SET person_id = ?, updated_at = datetime('now') WHERE id = ?`).run(personId, userId);
  return getUser(userId);
}
