import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { ready } from './db/index.js';
import authRouter from './routes/auth.js';
import personsRouter from './routes/persons.js';
import treeRouter from './routes/tree.js';
import adminRouter from './routes/admin.js';
import contentRouter from './routes/content.js';
import { ensureBootstrapAdmin } from './services/userService.js';
import { HttpError } from './utils/httpError.js';

/** Kết nối DB + migration + tạo admin đầu tiên — 1 lần mỗi tiến trình (mỗi cold start trên Vercel). */
let initPromise = null;
function init() {
  if (!initPromise) {
    initPromise = (async () => {
      await ready();
      await ensureBootstrapAdmin();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true); // sau proxy của Vercel: req.ip lấy từ X-Forwarded-For
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api', async (_req, _res, next) => {
    await init();
    next();
  });
  app.use('/api/auth', authRouter);
  app.use('/api/persons', personsRouter);
  app.use('/api/tree', treeRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', contentRouter);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'API không tồn tại')));

  // Chạy server thường (production local/VPS): phục vụ frontend đã build + fallback cho React Router.
  // Trên Vercel, frontend được phục vụ trực tiếp từ client/dist nên phần này không dùng tới.
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  }

  // Xử lý lỗi tập trung -> JSON { error, details?, code? }
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, details: err.details, code: err.code });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON gửi lên không hợp lệ' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: `Dữ liệu gửi lên quá lớn (tối đa ${config.maxUploadMb}MB cho file)` });
    }
    console.error(err);
    res.status(500).json({ error: 'Lỗi máy chủ, vui lòng thử lại' });
  });

  return app;
}
