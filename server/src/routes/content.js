/**
 * Cài đặt công khai, đề xuất, tư liệu, bảng tin, sổ quỹ, sự kiện.
 * Mount tại /api (xem app.js).
 */
import express, { Router } from 'express';
import { config } from '../config.js';
import { requireAdmin, requireAuth, requireEditor, requireViewer } from '../middleware/auth.js';
import { getSettings } from '../services/settingsService.js';
import * as proposals from '../services/proposalService.js';
import * as media from '../services/mediaService.js';
import * as content from '../services/contentService.js';
import { parseId } from '../utils/validate.js';

const router = Router();

// ---------------- Cài đặt (đọc công khai) ----------------
router.get('/settings', (_req, res) => res.json({ data: getSettings() }));

// ---------------- Đề xuất thay đổi ----------------
router.get('/proposals', requireAuth, (req, res) => {
  res.json({ data: proposals.listProposals({ status: req.query.status, user: req.user }) });
});
router.get('/proposals/pending-count', requireAuth, (_req, res) => {
  res.json({ data: { count: proposals.countPendingProposals() } });
});
router.post('/proposals', requireAuth, (req, res) => {
  res.status(201).json({ data: proposals.createProposal(req.body, req.user) });
});
router.post('/proposals/:id/approve', requireAdmin, (req, res) => {
  res.json({ data: proposals.approveProposal(parseId(req.params.id), req.user, req.body?.reviewNote) });
});
router.post('/proposals/:id/reject', requireAdmin, (req, res) => {
  res.json({ data: proposals.rejectProposal(parseId(req.params.id), req.user, req.body?.reviewNote) });
});
router.delete('/proposals/:id', requireAuth, (req, res) => {
  proposals.cancelProposal(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Thư viện tư liệu ----------------
router.get('/media', requireViewer, (req, res) => {
  res.json({ data: media.listMedia({ personId: req.query.personId, category: req.query.category }) });
});
router.get('/media/:id/file', requireViewer, (req, res) => {
  const { filePath, mimeType } = media.getMediaFile(parseId(req.params.id));
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath);
});
// Upload: body là nội dung file thô, Content-Type = loại file; thông tin khác qua query string.
router.post(
  '/media',
  requireEditor,
  express.raw({ type: media.ALLOWED_MIME, limit: `${config.maxUploadMb}mb` }),
  (req, res) => {
    res.status(201).json({ data: media.saveUpload(req.body, req.headers['content-type'], req.query, req.user) });
  },
);
router.put('/media/:id', requireEditor, (req, res) => {
  res.json({ data: media.updateMedia(parseId(req.params.id), req.body, req.user) });
});
router.delete('/media/:id', requireEditor, (req, res) => {
  media.deleteMedia(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Bảng tin / tộc ước / gia huấn / bảng vàng ----------------
router.get('/posts', requireViewer, (req, res) => res.json({ data: content.listPosts({ category: req.query.category }) }));
router.post('/posts', requireEditor, (req, res) => res.status(201).json({ data: content.createPost(req.body, req.user) }));
router.put('/posts/:id', requireEditor, (req, res) => res.json({ data: content.updatePost(parseId(req.params.id), req.body, req.user) }));
router.delete('/posts/:id', requireEditor, (req, res) => {
  content.deletePost(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Sổ quỹ (chỉ người trong họ đã đăng nhập) ----------------
router.get('/fund', requireAuth, (req, res) => res.json({ data: content.listFund({ year: req.query.year }) }));
router.post('/fund', requireEditor, (req, res) => res.status(201).json({ data: content.createFund(req.body, req.user) }));
router.put('/fund/:id', requireEditor, (req, res) => res.json({ data: content.updateFund(parseId(req.params.id), req.body, req.user) }));
router.delete('/fund/:id', requireEditor, (req, res) => {
  content.deleteFund(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Sự kiện dòng họ ----------------
router.get('/events', requireViewer, (_req, res) => res.json({ data: content.listEvents() }));
router.post('/events', requireEditor, (req, res) => res.status(201).json({ data: content.createEvent(req.body, req.user) }));
router.put('/events/:id', requireEditor, (req, res) => res.json({ data: content.updateEvent(parseId(req.params.id), req.body, req.user) }));
router.delete('/events/:id', requireEditor, (req, res) => {
  content.deleteEvent(parseId(req.params.id), req.user);
  res.status(204).end();
});

export default router;
