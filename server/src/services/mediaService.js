/**
 * Thư viện tư liệu. File lưu trên ổ đĩa (server/uploads) — CHỈ dùng được khi chạy server thường (local/VPS).
 * Trên Vercel ổ đĩa chỉ đọc: tính năng Tư liệu đang tắt ở giao diện (client/src/config/features.js);
 * muốn bật trên Vercel cần chuyển sang kho lưu trữ ngoài (vd Vercel Blob).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { all, get, run } from '../db/index.js';
import { config } from '../config.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { parseEnum, parseIntField, parseText, throwIfErrors } from '../utils/validate.js';
import { logAudit } from './auditService.js';

export const MEDIA_CATEGORIES = ['portrait', 'document', 'decree', 'tomb', 'genealogy', 'other'];

/** Chỉ cho phép các loại file an toàn. */
const MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};
export const ALLOWED_MIME = Object.keys(MIME_EXT);

const SELECT = 'SELECT m.*, p.full_name AS person_name FROM media m LEFT JOIN persons p ON p.id = m.person_id';
const byId = (id) => get(`${SELECT} WHERE m.id = ?`, [id]);
const ensureDir = () => fs.mkdirSync(config.uploadsDir, { recursive: true });

export function toMedia(row) {
  if (!row) return null;
  return {
    id: row.id,
    personId: row.person_id,
    personName: row.person_name ?? null,
    title: row.title,
    description: row.description,
    category: row.category,
    mimeType: row.mime_type,
    size: row.size,
    createdAt: row.created_at,
  };
}

export async function listMedia({ personId, category } = {}) {
  const where = [];
  const params = [];
  if (personId) {
    where.push('m.person_id = ?');
    params.push(Number(personId));
  }
  if (category) {
    where.push('m.category = ?');
    params.push(category);
  }
  return (await all(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY m.id DESC`, params)).map(toMedia);
}

async function parseMeta(src = {}) {
  const errors = {};
  const personId = parseIntField(src.personId, 'personId', 'Thành viên', 1, Number.MAX_SAFE_INTEGER, errors);
  if (personId && !(await get('SELECT 1 AS ok FROM persons WHERE id = ?', [personId]))) errors.personId = 'Thành viên không tồn tại';
  const meta = {
    personId,
    title: parseText(src.title, 'title', 'Tiêu đề', 200, errors),
    description: parseText(src.description, 'description', 'Mô tả', 2000, errors),
    category: parseEnum(src.category, 'category', 'Loại tư liệu', MEDIA_CATEGORIES, errors, 'other'),
  };
  throwIfErrors(errors);
  return meta;
}

/**
 * Lưu file tải lên (body thô) vào thư mục uploads.
 * @param {Buffer} buffer
 * @param {string} mimeType
 * @param {object} query  { personId, title, description, category, setAsAvatar }
 */
export async function saveUpload(buffer, mimeType, query, user) {
  const mime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (!MIME_EXT[mime]) throw badRequest('Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF hoặc file PDF');
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw badRequest('File rỗng');
  const meta = await parseMeta(query);

  ensureDir();
  const fileName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${MIME_EXT[mime]}`;
  fs.writeFileSync(path.join(config.uploadsDir, fileName), buffer);
  const { lastInsertRowid: id } = await run(
    `INSERT INTO media (person_id, title, description, category, file_name, mime_type, size, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [meta.personId, meta.title, meta.description, meta.category, fileName, mime, buffer.length, user?.id ?? null],
  );
  if (meta.personId && (query.setAsAvatar === '1' || query.setAsAvatar === 'true') && mime.startsWith('image/')) {
    await run(`UPDATE persons SET avatar_media_id = ?, updated_at = datetime('now') WHERE id = ?`, [id, meta.personId]);
  }
  const media = toMedia(await byId(id));
  await logAudit({ user, action: 'create', entityType: 'media', entityId: id, summary: `Tải lên tư liệu "${media.title || fileName}"`, after: media });
  return media;
}

export async function updateMedia(id, body, user) {
  const before = toMedia(await byId(id));
  if (!before) throw notFound('Không tìm thấy tư liệu');
  const meta = await parseMeta(body);
  await run('UPDATE media SET person_id = ?, title = ?, description = ?, category = ? WHERE id = ?', [
    meta.personId,
    meta.title,
    meta.description,
    meta.category,
    id,
  ]);
  const after = toMedia(await byId(id));
  await logAudit({ user, action: 'update', entityType: 'media', entityId: id, summary: `Sửa tư liệu "${after.title || id}"`, before, after });
  return after;
}

export async function deleteMedia(id, user) {
  const row = await byId(id);
  if (!row) throw notFound('Không tìm thấy tư liệu');
  await run('UPDATE persons SET avatar_media_id = NULL WHERE avatar_media_id = ?', [id]);
  await run('DELETE FROM media WHERE id = ?', [id]);
  fs.rmSync(path.join(config.uploadsDir, row.file_name), { force: true });
  await logAudit({ user, action: 'delete', entityType: 'media', entityId: id, summary: `Xoá tư liệu "${row.title || row.file_name}"`, before: toMedia(row) });
}

/** Đường dẫn file trên đĩa (đã kiểm tra tồn tại). */
export async function getMediaFile(id) {
  const row = await byId(id);
  if (!row) throw notFound('Không tìm thấy tư liệu');
  const filePath = path.join(config.uploadsDir, path.basename(row.file_name));
  if (!fs.existsSync(filePath)) throw notFound('File không còn tồn tại trên máy chủ');
  return { filePath, mimeType: row.mime_type };
}
