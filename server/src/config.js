import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');

// Nạp biến môi trường từ server/.env (nếu có) — dùng tính năng có sẵn của Node, không cần dotenv.
// Biến đã có sẵn trong môi trường sẽ KHÔNG bị ghi đè.
try {
  process.loadEnvFile(path.join(SERVER_ROOT, '.env'));
} catch {
  // Không có file .env -> dùng giá trị mặc định bên dưới.
}

const env = process.env;

export const config = {
  port: Number(env.PORT) || 4000,
  // Tài khoản quản trị đầu tiên: chỉ dùng để TẠO khi bảng users đang trống.
  adminUsername: env.ADMIN_USERNAME || 'admin',
  adminPassword: env.ADMIN_PASSWORD || 'admin123',
  jwtSecret: env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  dbPath: path.resolve(SERVER_ROOT, env.DB_PATH || './data/family_tree.db'),
  // Có ĐỦ TURSO_DATABASE_URL + TURSO_AUTH_TOKEN -> dùng Turso (cloud, cho Vercel); thiếu -> file SQLite local (dbPath)
  tursoUrl: env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN ? env.TURSO_DATABASE_URL : '',
  tursoToken: env.TURSO_AUTH_TOKEN || '',
  uploadsDir: path.resolve(SERVER_ROOT, env.UPLOADS_DIR || './uploads'),
  maxUploadMb: Number(env.MAX_UPLOAD_MB) || 15,
  clientDist: path.resolve(SERVER_ROOT, '../client/dist'),
  isProduction: env.NODE_ENV === 'production',
};

if (config.isProduction && (config.adminPassword === 'admin123' || config.jwtSecret === 'dev-secret-change-me')) {
  console.warn('[CẢNH BÁO] Đang dùng ADMIN_PASSWORD/JWT_SECRET mặc định ở môi trường production. Hãy đặt trong server/.env');
}
