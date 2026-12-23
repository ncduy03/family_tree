/**
 * Lớp truy cập database dùng @libsql/client — MỘT bộ code chạy được cả:
 *   - Local:  file SQLite (DB_PATH, mặc định server/data/family_tree.db)
 *   - Cloud:  Turso (khi có TURSO_DATABASE_URL + TURSO_AUTH_TOKEN) — dùng trên Vercel
 *
 * API (đều async):
 *   all(sql, args)  -> mảng object      get(sql, args) -> object | null
 *   run(sql, args)  -> { lastInsertRowid, changes }
 *   exec(sql)       -> chạy nhiều câu lệnh (migration, xoá hàng loạt)
 *   transaction(fn) -> chạy fn trong 1 transaction; gọi lồng nhau thì dùng chung transaction ngoài
 *   ready()         -> đảm bảo đã kết nối + chạy migration (gọi 1 lần, các lần sau dùng lại)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createClient } from '@libsql/client';
import { config } from '../config.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

export const isRemote = !!config.tursoUrl;
if (!isRemote) fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const client = createClient(
  isRemote
    ? { url: config.tursoUrl, authToken: config.tursoToken }
    : { url: `file:${config.dbPath.replace(/\\/g, '/')}` },
);

// Transaction đang chạy của "luồng" async hiện tại (để các hàm service gọi lồng nhau dùng chung)
const txStore = new AsyncLocalStorage();
const conn = () => txStore.getStore() ?? client;

const normArgs = (args = []) =>
  args.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));

const toObject = (columns, row) => {
  const o = {};
  columns.forEach((c, i) => {
    const v = row[i];
    o[c] = typeof v === 'bigint' ? Number(v) : v;
  });
  return o;
};

export async function all(sql, args) {
  const rs = await conn().execute({ sql, args: normArgs(args) });
  return rs.rows.map((r) => toObject(rs.columns, r));
}

export async function get(sql, args) {
  return (await all(sql, args))[0] ?? null;
}

export async function run(sql, args) {
  const rs = await conn().execute({ sql, args: normArgs(args) });
  return {
    lastInsertRowid: rs.lastInsertRowid != null ? Number(rs.lastInsertRowid) : null,
    changes: rs.rowsAffected,
  };
}

export async function exec(sql) {
  await conn().executeMultiple(sql);
}

/**
 * Chạy fn trong transaction. Lỗi ném ra -> ROLLBACK toàn bộ.
 * Gọi lồng nhau (vd duyệt đề xuất -> tạo thành viên): transaction trong dùng chung transaction ngoài.
 * @template T
 * @param {() => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function transaction(fn) {
  if (txStore.getStore()) return fn();
  const tx = await client.transaction('write');
  try {
    const result = await txStore.run(tx, fn);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback().catch(() => {});
    throw err;
  } finally {
    tx.close();
  }
}

/**
 * Migration: file NNN_ten.sql trong migrations/, phiên bản đã chạy lưu ở bảng schema_migrations.
 * (DB cũ dùng PRAGMA user_version sẽ được chuyển sang tự động.)
 * Muốn đổi schema: thêm file mới, KHÔNG sửa file cũ.
 */
async function migrate() {
  await client.execute(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))",
  );
  const applied = new Set((await client.execute('SELECT version FROM schema_migrations')).rows.map((r) => Number(r[0])));

  if (!applied.size) {
    // DB tạo từ phiên bản dùng node:sqlite: phiên bản nằm trong PRAGMA user_version
    try {
      const uv = Number((await client.execute('PRAGMA user_version')).rows[0]?.[0] ?? 0);
      for (let v = 1; v <= uv; v++) {
        await client.execute({ sql: 'INSERT INTO schema_migrations (version) VALUES (?)', args: [v] });
        applied.add(v);
      }
    } catch {
      /* Turso có thể không hỗ trợ PRAGMA user_version -> coi như DB mới */
    }
  }

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort();
  for (const file of files) {
    const version = parseInt(file, 10);
    if (applied.has(version)) continue;
    await client.executeMultiple(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    await client.execute({ sql: 'INSERT INTO schema_migrations (version) VALUES (?)', args: [version] });
    console.log(`[db] Đã áp dụng migration ${file}`);
  }
}

let readyPromise = null;
/** Kết nối + migration, chỉ chạy 1 lần cho mỗi tiến trình (mỗi lần "cold start" trên Vercel). */
export function ready() {
  if (!readyPromise) {
    readyPromise = (async () => {
      if (!isRemote) await client.execute('PRAGMA foreign_keys = ON');
      await migrate();
    })().catch((err) => {
      readyPromise = null; // lần sau thử lại
      throw err;
    });
  }
  return readyPromise;
}

export function close() {
  client.close();
}
