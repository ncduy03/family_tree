import crypto from 'node:crypto';
import { all, get, run } from '../db/index.js';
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

const SELECT_USER = `
  SELECT u.*, p.full_name AS person_name FROM users u
  LEFT JOIN persons p ON p.id = u.person_id`;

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

export const listUsers = async () => (await all(`${SELECT_USER} ORDER BY u.id`)).map(toUser);
export const getUser = async (id) => toUser(await get(`${SELECT_USER} WHERE u.id = ?`, [id]));
const byUsername = (username) => get('SELECT * FROM users WHERE username = ?', [username]);
const countAdmins = async () => (await get("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'")).n;
const personExists = async (id) => !!(await get('SELECT 1 AS ok FROM persons WHERE id = ?', [id]));

export async function findUserForLogin(username, password) {
  const row = await byUsername(String(username ?? '').trim());
  if (!row || !verifyPassword(password ?? '', row.password_hash)) return null;
  return getUser(row.id);
}

/** Tạo tài khoản quản trị đầu tiên từ .env / biến môi trường nếu bảng users đang trống. */
export async function ensureBootstrapAdmin() {
  if ((await get('SELECT COUNT(*) AS n FROM users')).n > 0) return;
  await run('INSERT INTO users (username, password_hash, display_name, role, person_id) VALUES (?, ?, ?, ?, ?)', [
    config.adminUsername,
    hashPassword(config.adminPassword),
    'Quản trị viên',
    'admin',
    null,
  ]);
  console.log(`[auth] Đã tạo tài khoản quản trị "${config.adminUsername}" từ cấu hình`);
}

/* ------------------------------ Validate ---------------------------- */

async function parseUserInput(body = {}, { creating }) {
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
  if (out.personId && !(await personExists(out.personId))) errors.personId = 'Thành viên không tồn tại';
  throwIfErrors(errors);
  return out;
}

/* ------------------------------- Write ------------------------------ */

export async function createUser(body, actor) {
  const data = await parseUserInput(body, { creating: true });
  if (await byUsername(data.username)) throw badRequest('Tên đăng nhập đã tồn tại', { username: 'Đã tồn tại' });
  const { lastInsertRowid: id } = await run(
    'INSERT INTO users (username, password_hash, display_name, role, person_id) VALUES (?, ?, ?, ?, ?)',
    [data.username, hashPassword(data.password), data.displayName, data.role, data.personId],
  );
  const user = await getUser(id);
  await logAudit({ user: actor, action: 'create', entityType: 'user', entityId: id, summary: `Tạo tài khoản "${user.username}" (${ROLE_LABELS[user.role]})`, after: user });
  return user;
}

export async function updateUser(id, body, actor) {
  const before = await getUser(id);
  if (!before) throw notFound('Không tìm thấy tài khoản');
  const data = await parseUserInput(body, { creating: false });
  if (before.role === 'admin' && data.role !== 'admin' && (await countAdmins()) <= 1) {
    throw badRequest('Phải còn ít nhất 1 tài khoản quản trị');
  }
  await run(`UPDATE users SET display_name = ?, role = ?, person_id = ?, updated_at = datetime('now') WHERE id = ?`, [
    data.displayName,
    data.role,
    data.personId,
    id,
  ]);
  if (data.password) {
    await run(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`, [hashPassword(data.password), id]);
  }
  const after = await getUser(id);
  await logAudit({ user: actor, action: 'update', entityType: 'user', entityId: id, summary: `Sửa tài khoản "${after.username}"${data.password ? ' (đổi mật khẩu)' : ''}`, before, after });
  return after;
}

export async function deleteUser(id, actor) {
  const before = await getUser(id);
  if (!before) throw notFound('Không tìm thấy tài khoản');
  if (actor?.id === id) throw badRequest('Không thể tự xoá tài khoản của mình');
  if (before.role === 'admin' && (await countAdmins()) <= 1) throw badRequest('Phải còn ít nhất 1 tài khoản quản trị');
  await run('UPDATE proposals SET user_id = NULL WHERE user_id = ?', [id]);
  await run('UPDATE proposals SET reviewed_by = NULL WHERE reviewed_by = ?', [id]);
  await run('DELETE FROM users WHERE id = ?', [id]);
  await logAudit({ user: actor, action: 'delete', entityType: 'user', entityId: id, summary: `Xoá tài khoản "${before.username}"`, before });
}

export async function changeOwnPassword(userId, currentPassword, newPassword) {
  const row = await get('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row) throw notFound('Không tìm thấy tài khoản');
  if (!verifyPassword(currentPassword ?? '', row.password_hash)) {
    throw badRequest('Mật khẩu hiện tại không đúng', { currentPassword: 'Không đúng' });
  }
  if (String(newPassword ?? '').length < 6) throw badRequest('Mật khẩu mới tối thiểu 6 ký tự', { newPassword: 'Tối thiểu 6 ký tự' });
  await run(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`, [hashPassword(newPassword), userId]);
}

/** Gắn tài khoản với 1 người trên phả đồ. */
export async function setOwnPerson(userId, personId) {
  if (personId != null && !(await personExists(personId))) throw badRequest('Thành viên không tồn tại');
  await run(`UPDATE users SET person_id = ?, updated_at = datetime('now') WHERE id = ?`, [personId, userId]);
  return getUser(userId);
}
