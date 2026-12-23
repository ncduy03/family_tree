import { db } from '../db/index.js';

const stmt = {
  insert: db.prepare(`
    INSERT INTO audit_logs (user_id, username, action, entity_type, entity_id, summary, before_json, after_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
  byId: db.prepare('SELECT * FROM audit_logs WHERE id = ?'),
};

const json = (v) => (v === undefined || v === null ? null : JSON.stringify(v));
const parse = (s) => (s ? JSON.parse(s) : null);

/**
 * Ghi nhật ký. Gọi bên trong cùng transaction với thao tác ghi nếu có.
 * @param {{ user?: {id:number, username:string}|null, action: string, entityType: string,
 *           entityId?: number|null, summary?: string, before?: any, after?: any }} entry
 */
export function logAudit({ user, action, entityType, entityId = null, summary = null, before, after }) {
  stmt.insert.run(
    user?.id ?? null,
    user?.username ?? 'hệ thống',
    action,
    entityType,
    entityId,
    summary,
    json(before),
    json(after),
  );
}

export function toAuditLog(row, { withData = false } = {}) {
  if (!row) return null;
  const log = {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
    createdAt: row.created_at,
  };
  if (withData) {
    log.before = parse(row.before_json);
    log.after = parse(row.after_json);
  }
  return log;
}

export function listAuditLogs({ entityType, entityId, limit = 50, offset = 0 } = {}) {
  const where = [];
  const params = [];
  if (entityType) {
    where.push('entity_type = ?');
    params.push(entityType);
  }
  if (entityId) {
    where.push('entity_id = ?');
    params.push(entityId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM audit_logs ${whereSql}`).get(...params).n;
  const rows = db
    .prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, Math.min(Number(limit) || 50, 200), Number(offset) || 0);
  return { total, items: rows.map((r) => toAuditLog(r, { withData: true })) };
}

export function getAuditLog(id) {
  return toAuditLog(stmt.byId.get(id), { withData: true });
}
