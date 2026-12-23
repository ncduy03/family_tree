/**
 * Truy cập ĐỒNG BỘ file SQLite local bằng node:sqlite — CHỈ dùng cho các script seed chạy trên máy.
 * (Server dùng db/index.js với @libsql/client.) Muốn đưa dữ liệu lên Turso: seed local rồi chạy `npm run db:push`.
 */
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';
import { close, isRemote, ready } from './index.js';

if (isRemote) {
  console.error('[seed] Script seed chỉ chạy trên file SQLite local. Hãy bỏ TURSO_DATABASE_URL khỏi môi trường, seed xong rồi chạy "npm run db:push".');
  process.exit(1);
}

// Đảm bảo schema mới nhất (migration chạy qua libsql), rồi đóng kết nối libsql
await ready();
close();

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA foreign_keys = ON;');

let depth = 0;
/** Transaction đồng bộ, lồng được bằng SAVEPOINT. */
export function transaction(fn) {
  const sp = `sp_${depth}`;
  db.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${sp}`);
  depth++;
  try {
    const result = fn();
    depth--;
    db.exec(depth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
    return result;
  } catch (err) {
    depth--;
    db.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
    throw err;
  }
}

/** Ghi nhật ký (bản đồng bộ cho script). */
export function logAuditSync({ action, entityType, entityId = null, summary = null }) {
  db.prepare(
    "INSERT INTO audit_logs (user_id, username, action, entity_type, entity_id, summary) VALUES (NULL, 'hệ thống', ?, ?, ?, ?)",
  ).run(action, entityType, entityId, summary);
}
