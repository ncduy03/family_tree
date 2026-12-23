import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { parseEnum, parseIntField, parseText, throwIfErrors } from '../utils/validate.js';
import { logAudit } from './auditService.js';

fs.mkdirSync(config.uploadsDir, { recursive: true });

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

const stmt = {
  insert: db.prepare(`
    INSERT INTO media (person_id, title, description, category, file_name, mime_type, size, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
  byId: db.prepare(`
    SELECT m.*, p.full_name AS person_name FROM media m
    LEFT JOIN persons p ON p.id = m.person_id WHERE m.id = ?`),
  update: db.prepare('UPDATE media SET person_id = ?, title = ?, description = ?, category = ? WHERE id = ?'),
  delete: db.prepare('DELETE FROM media WHERE id = ?'),
  clearAvatar: db.prepare('UPDATE persons SET avatar_media_id = NULL WHERE avatar_media_id = ?'),
  setAvatar: db.prepare(`UPDATE persons SET avatar_media_id = ?, updated_at = datetime('now') WHERE id = ?`),
  personExists: db.prepare('SELECT 1 FROM persons WHERE id = ?'),
};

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

export function listMedia({ personId, category } = {}) {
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
  return db
    .prepare(`
      SELECT m.*, p.full_name AS person_name FROM media m
      LEFT JOIN persons p ON p.id = m.person_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY m.id DESC`)
    .all(...params)
    .map(toMedia);
}

function parseMeta(src = {}) {
  const errors = {};
  const personId = parseIntField(src.personId, 'personId', 'Thành viên', 1, Number.MAX_SAFE_INTEGER, errors);
  if (personId && !stmt.personExists.get(personId)) errors.personId = 'Thành viên không tồn tại';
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
export function saveUpload(buffer, mimeType, query, user) {
  const mime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (!MIME_EXT[mime]) throw badRequest('Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF hoặc file PDF');
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw badRequest('File rỗng');
  const meta = parseMeta(query);

  const fileName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${MIME_EXT[mime]}`;
  fs.writeFileSync(path.join(config.uploadsDir, fileName), buffer);
  const id = Number(
    stmt.insert.run(meta.personId, meta.title, meta.description, meta.category, fileName, mime, buffer.length, user?.id ?? null)
      .lastInsertRowid,
  );
  if (meta.personId && (query.setAsAvatar === '1' || query.setAsAvatar === 'true') && mime.startsWith('image/')) {
    stmt.setAvatar.run(id, meta.personId);
  }
  const media = toMedia(stmt.byId.get(id));
  logAudit({ user, action: 'create', entityType: 'media', entityId: id, summary: `Tải lên tư liệu "${media.title || fileName}"`, after: media });
  return media;
}

export function updateMedia(id, body, user) {
  const before = toMedia(stmt.byId.get(id));
  if (!before) throw notFound('Không tìm thấy tư liệu');
  const meta = parseMeta(body);
  stmt.update.run(meta.personId, meta.title, meta.description, meta.category, id);
  const after = toMedia(stmt.byId.get(id));
  logAudit({ user, action: 'update', entityType: 'media', entityId: id, summary: `Sửa tư liệu "${after.title || id}"`, before, after });
  return after;
}

export function deleteMedia(id, user) {
  const row = stmt.byId.get(id);
  if (!row) throw notFound('Không tìm thấy tư liệu');
  stmt.clearAvatar.run(id);
  stmt.delete.run(id);
  fs.rmSync(path.join(config.uploadsDir, row.file_name), { force: true });
  logAudit({ user, action: 'delete', entityType: 'media', entityId: id, summary: `Xoá tư liệu "${row.title || row.file_name}"`, before: toMedia(row) });
}

/** Đường dẫn file trên đĩa (đã kiểm tra tồn tại). */
export function getMediaFile(id) {
  const row = stmt.byId.get(id);
  if (!row) throw notFound('Không tìm thấy tư liệu');
  const filePath = path.join(config.uploadsDir, path.basename(row.file_name));
  if (!fs.existsSync(filePath)) throw notFound('File không còn tồn tại trên máy chủ');
  return { filePath, mimeType: row.mime_type };
}
