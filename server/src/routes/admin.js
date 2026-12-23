/**
 * Các chức năng chỉ dành cho QUẢN TRỊ: sao lưu, tài khoản, cài đặt, nhật ký & khôi phục.
 */
import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { exportAll, importAll } from '../services/backupService.js';
import { createUser, deleteUser, listUsers, updateUser } from '../services/userService.js';
import { parseSettingsInput, updateSettings } from '../services/settingsService.js';
import { listAuditLogs } from '../services/auditService.js';
import { restoreFromAudit } from '../services/personService.js';
import { parseId } from '../utils/validate.js';

const router = Router();
router.use(requireAdmin);

// ---- Sao lưu ----
router.get('/export', (_req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', `attachment; filename="gia-pha-${date}.json"`);
  res.json(exportAll());
});

router.post('/import', (req, res) => {
  res.json({ data: importAll(req.body, req.user) });
});

// ---- Tài khoản ----
router.get('/users', (_req, res) => res.json({ data: listUsers() }));
router.post('/users', (req, res) => res.status(201).json({ data: createUser(req.body, req.user) }));
router.put('/users/:id', (req, res) => res.json({ data: updateUser(parseId(req.params.id), req.body, req.user) }));
router.delete('/users/:id', (req, res) => {
  deleteUser(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---- Cài đặt ----
router.put('/settings', (req, res) => res.json({ data: updateSettings(parseSettingsInput(req.body), req.user) }));

// ---- Nhật ký & khôi phục ----
router.get('/audit', (req, res) => {
  const { entityType, entityId, limit, offset } = req.query;
  res.json({ data: listAuditLogs({ entityType, entityId: entityId ? Number(entityId) : undefined, limit, offset }) });
});

router.post('/audit/:id/restore', (req, res) => {
  res.json({ data: restoreFromAudit(parseId(req.params.id), req.user) });
});

export default router;
