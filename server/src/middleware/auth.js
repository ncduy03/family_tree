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

/** Gắn req.user nếu có token hợp lệ; không có thì bỏ qua. */
export function optionalAuth(req, _res, next) {
  const token = readToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = getUser(Number(payload.sub)) || null;
  } catch {
    req.user = null;
  }
  next();
}

/** Bắt buộc đăng nhập. */
export function requireAuth(req, res, next) {
  optionalAuth(req, res, () => (req.user ? next() : next(unauthorized())));
}

/** Bắt buộc có một trong các vai trò. */
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    requireAuth(req, res, (err) => {
      if (err) return next(err);
      if (!roles.includes(req.user.role)) return next(forbidden());
      next();
    });

export const requireEditor = requireRole('admin', 'editor');
export const requireAdmin = requireRole('admin');

/** Cho phép xem nếu gia phả công khai, hoặc đã đăng nhập khi ở chế độ riêng tư. Gắn req.settings. */
export function requireViewer(req, res, next) {
  optionalAuth(req, res, () => {
    req.settings = getSettings();
    if (req.settings.visibility === 'private' && !req.user) {
      return next(unauthorized('Gia phả đang ở chế độ riêng tư. Vui lòng đăng nhập để xem.', 'PRIVATE'));
    }
    next();
  });
}
