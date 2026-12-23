import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

let depth = 0;

/**
 * Chạy transaction đồng bộ. Lỗi ném ra trong fn sẽ ROLLBACK.
 * Hỗ trợ lồng nhau (transaction trong transaction) bằng SAVEPOINT.
 * @template T
 * @param {() => T} fn
 * @returns {T}
 */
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

/**
 * Migration đơn giản: file NNN_ten.sql trong thư mục migrations/,
 * phiên bản đã áp dụng lưu ở PRAGMA user_version.
 * Muốn đổi schema: thêm file mới (vd 002_add_avatar.sql), KHÔNG sửa file cũ.
 */
function runMigrations() {
  const current = db.prepare('PRAGMA user_version').get().user_version;
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort();

  for (const file of files) {
    const version = parseInt(file, 10);
    if (version <= current) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    transaction(() => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version}`);
    });
    console.log(`[db] Đã áp dụng migration ${file}`);
  }
}

runMigrations();
