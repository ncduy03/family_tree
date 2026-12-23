/**
 * Chép TOÀN BỘ dữ liệu từ file SQLite local (DB_PATH) lên Turso.
 *   npm run db:push            -> chỉ chép khi Turso đang trống (chưa có thành viên)
 *   npm run db:push -- --force -> XOÁ dữ liệu trên Turso rồi chép lại
 *
 * Cần TURSO_DATABASE_URL và TURSO_AUTH_TOKEN (đặt trong server/.env hoặc biến môi trường).
 * Không chép file ảnh (server/uploads) — tính năng Tư liệu chưa hỗ trợ trên Vercel.
 */
import { createClient } from '@libsql/client';
import { config } from '../config.js';
import { client as remote, isRemote, ready } from './index.js';

if (!isRemote) {
  console.error('[db:push] Thiếu TURSO_DATABASE_URL / TURSO_AUTH_TOKEN (đặt trong server/.env).');
  process.exit(1);
}
const force = process.argv.includes('--force');

// Thứ tự bảng tôn trọng khoá ngoại (bảng được tham chiếu chép trước)
const TABLES = ['persons', 'users', 'marriages', 'parent_child', 'media', 'posts', 'fund_transactions', 'events', 'settings', 'proposals', 'audit_logs'];

const local = createClient({ url: `file:${config.dbPath.replace(/\\/g, '/')}` });

await ready(); // tạo schema trên Turso nếu chưa có
const remoteCount = Number((await remote.execute('SELECT COUNT(*) FROM persons')).rows[0][0]);
if (remoteCount > 0 && !force) {
  console.log(`[db:push] Turso đã có ${remoteCount} thành viên — bỏ qua. Dùng "npm run db:push -- --force" để ghi đè.`);
  process.exit(0);
}

if (force) {
  for (const t of [...TABLES].reverse()) await remote.execute(`DELETE FROM ${t}`);
  await remote.execute('DELETE FROM sqlite_sequence').catch(() => {});
}

for (const table of TABLES) {
  const rs = await local.execute(`SELECT * FROM ${table}`);
  if (!rs.rows.length) {
    console.log(`[db:push] ${table}: 0`);
    continue;
  }
  const cols = rs.columns;
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
  // Gửi theo lô 200 dòng / lần để nhanh và không vượt giới hạn request
  for (let i = 0; i < rs.rows.length; i += 200) {
    const batch = rs.rows.slice(i, i + 200).map((row) => ({ sql, args: cols.map((_, j) => row[j]) }));
    await remote.batch(batch, 'write');
  }
  console.log(`[db:push] ${table}: ${rs.rows.length}`);
}

local.close();
remote.close();
console.log('[db:push] Xong. Dữ liệu đã có trên Turso.');
