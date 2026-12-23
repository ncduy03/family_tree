import { Router } from 'express';
import { requireAuth, signToken } from '../middleware/auth.js';
import { changeOwnPassword, findUserForLogin, setOwnPerson } from '../services/userService.js';
import { HttpError, unauthorized } from '../utils/httpError.js';

const router = Router();

// Giới hạn đăng nhập sai: tối đa 10 lần / 15 phút / IP (lưu trong bộ nhớ của tiến trình).
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 10;
const failures = new Map();

router.post('/login', async (req, res) => {
  const ip = req.ip;
  const now = Date.now();
  const rec = failures.get(ip);
  if (rec && now - rec.first < WINDOW_MS && rec.count >= MAX_FAILS) {
    throw new HttpError(429, 'Đăng nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút');
  }

  const { username, password } = req.body || {};
  const user = await findUserForLogin(username, password);
  if (!user) {
    if (!rec || now - rec.first >= WINDOW_MS) failures.set(ip, { first: now, count: 1 });
    else rec.count += 1;
    throw unauthorized('Sai tên đăng nhập hoặc mật khẩu');
  }

  failures.delete(ip);
  res.json({ token: signToken(user), user });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  await changeOwnPassword(req.user.id, currentPassword, newPassword);
  res.json({ ok: true });
});

/** Gắn tài khoản với 1 người trên phả đồ. */
router.put('/me/person', requireAuth, async (req, res) => {
  const raw = req.body?.personId;
  const personId = raw === null || raw === '' || raw === undefined ? null : Number(raw);
  res.json({ user: await setOwnPerson(req.user.id, Number.isInteger(personId) ? personId : null) });
});

export default router;
