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
router.get('/settings', async (_req, res) => res.json({ data: await getSettings() }));

// ---------------- Đề xuất thay đổi ----------------
router.get('/proposals', requireAuth, async (req, res) => {
  res.json({ data: await proposals.listProposals({ status: req.query.status, user: req.user }) });
});
router.get('/proposals/pending-count', requireAuth, async (_req, res) => {
  res.json({ data: { count: await proposals.countPendingProposals() } });
});
router.post('/proposals', requireAuth, async (req, res) => {
  res.status(201).json({ data: await proposals.createProposal(req.body, req.user) });
});
router.post('/proposals/:id/approve', requireAdmin, async (req, res) => {
  res.json({ data: await proposals.approveProposal(parseId(req.params.id), req.user, req.body?.reviewNote) });
});
router.post('/proposals/:id/reject', requireAdmin, async (req, res) => {
  res.json({ data: await proposals.rejectProposal(parseId(req.params.id), req.user, req.body?.reviewNote) });
});
router.delete('/proposals/:id', requireAuth, async (req, res) => {
  await proposals.cancelProposal(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Thư viện tư liệu ----------------
router.get('/media', requireViewer, async (req, res) => {
  res.json({ data: await media.listMedia({ personId: req.query.personId, category: req.query.category }) });
});
router.get('/media/:id/file', requireViewer, async (req, res) => {
  const { filePath, mimeType } = await media.getMediaFile(parseId(req.params.id));
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath);
});
// Upload: body là nội dung file thô, Content-Type = loại file; thông tin khác qua query string.
router.post('/media', requireEditor, express.raw({ type: media.ALLOWED_MIME, limit: `${config.maxUploadMb}mb` }), async (req, res) => {
  res.status(201).json({ data: await media.saveUpload(req.body, req.headers['content-type'], req.query, req.user) });
});
router.put('/media/:id', requireEditor, async (req, res) => {
  res.json({ data: await media.updateMedia(parseId(req.params.id), req.body, req.user) });
});
router.delete('/media/:id', requireEditor, async (req, res) => {
  await media.deleteMedia(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Bảng tin / tộc ước / gia huấn / bảng vàng ----------------
router.get('/posts', requireViewer, async (req, res) => res.json({ data: await content.listPosts({ category: req.query.category }) }));
router.post('/posts', requireEditor, async (req, res) => res.status(201).json({ data: await content.createPost(req.body, req.user) }));
router.put('/posts/:id', requireEditor, async (req, res) => res.json({ data: await content.updatePost(parseId(req.params.id), req.body, req.user) }));
router.delete('/posts/:id', requireEditor, async (req, res) => {
  await content.deletePost(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Sổ quỹ (chỉ người trong họ đã đăng nhập) ----------------
router.get('/fund', requireAuth, async (req, res) => res.json({ data: await content.listFund({ year: req.query.year }) }));
router.post('/fund', requireEditor, async (req, res) => res.status(201).json({ data: await content.createFund(req.body, req.user) }));
router.put('/fund/:id', requireEditor, async (req, res) => res.json({ data: await content.updateFund(parseId(req.params.id), req.body, req.user) }));
router.delete('/fund/:id', requireEditor, async (req, res) => {
  await content.deleteFund(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---------------- Sự kiện dòng họ ----------------
router.get('/events', requireViewer, async (_req, res) => res.json({ data: await content.listEvents() }));
router.post('/events', requireEditor, async (req, res) => res.status(201).json({ data: await content.createEvent(req.body, req.user) }));
router.put('/events/:id', requireEditor, async (req, res) => res.json({ data: await content.updateEvent(parseId(req.params.id), req.body, req.user) }));
router.delete('/events/:id', requireEditor, async (req, res) => {
  await content.deleteEvent(parseId(req.params.id), req.user);
  res.status(204).end();
});

export default router;
