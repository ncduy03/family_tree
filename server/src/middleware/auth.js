import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { forbidden, unauthorized } from '../utils/httpError.js';
import { getUser } from '../services/userService.js';
import { getSettings } from '../services/settingsService.js';

/**
 * Vai trò:
 *  - admin  : toàn quyền (tài khoản, cài đặt, duyệt đề xuất, khôi phục, sao lưu)
 *  - editor : sửa trực tiếp thành viên, bài viết, sổ quỹ, sự kiện, tư liệu
 *  - member : xem (kể cả khi gia phả riêng tư), xem sổ quỹ, gửi đề xuất thay đổi
 *
 * Middleware async — Express 5 tự chuyển lỗi ném ra tới error handler.
 */
export function signToken(user) {
  return jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  // Cho phép ?token= để <img src> / link tải file hoạt động khi gia phả ở chế độ riêng tư.
  if (typeof req.query?.token === 'string') return req.query.token;
  return null;
}

/** Nạp req.user (một lần mỗi request) từ token; không có / sai token -> null. */
async function loadUser(req) {
  if (req.user !== undefined) return req.user;
  const token = readToken(req);
  req.user = null;
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      req.user = (await getUser(Number(payload.sub))) || null;
    } catch {
      req.user = null;
    }
  }
  return req.user;
}

/** Gắn req.user nếu có token hợp lệ; không có thì bỏ qua. */
export async function optionalAuth(req, _res, next) {
  await loadUser(req);
  next();
}

/** Bắt buộc đăng nhập. */
export async function requireAuth(req, _res, next) {
  if (!(await loadUser(req))) throw unauthorized();
  next();
}

/** Bắt buộc có một trong các vai trò. */
export const requireRole =
  (...roles) =>
  async (req, _res, next) => {
    const user = await loadUser(req);
    if (!user) throw unauthorized();
    if (!roles.includes(user.role)) throw forbidden();
    next();
  };

export const requireEditor = requireRole('admin', 'editor');
export const requireAdmin = requireRole('admin');

/** Cho phép xem nếu gia phả công khai, hoặc đã đăng nhập khi ở chế độ riêng tư. Gắn req.settings. */
export async function requireViewer(req, _res, next) {
  await loadUser(req);
  req.settings = await getSettings();
  if (req.settings.visibility === 'private' && !req.user) {
    throw unauthorized('Gia phả đang ở chế độ riêng tư. Vui lòng đăng nhập để xem.', 'PRIVATE');
  }
  next();
}
