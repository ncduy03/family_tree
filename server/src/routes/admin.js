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
router.get('/export', async (_req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', `attachment; filename="gia-pha-${date}.json"`);
  res.json(await exportAll());
});

router.post('/import', async (req, res) => {
  res.json({ data: await importAll(req.body, req.user) });
});

// ---- Tài khoản ----
router.get('/users', async (_req, res) => res.json({ data: await listUsers() }));
router.post('/users', async (req, res) => res.status(201).json({ data: await createUser(req.body, req.user) }));
router.put('/users/:id', async (req, res) => res.json({ data: await updateUser(parseId(req.params.id), req.body, req.user) }));
router.delete('/users/:id', async (req, res) => {
  await deleteUser(parseId(req.params.id), req.user);
  res.status(204).end();
});

// ---- Cài đặt ----
router.put('/settings', async (req, res) => res.json({ data: await updateSettings(parseSettingsInput(req.body), req.user) }));

// ---- Nhật ký & khôi phục ----
router.get('/audit', async (req, res) => {
  const { entityType, entityId, limit, offset } = req.query;
  res.json({ data: await listAuditLogs({ entityType, entityId: entityId ? Number(entityId) : undefined, limit, offset }) });
});

router.post('/audit/:id/restore', async (req, res) => {
  res.json({ data: await restoreFromAudit(parseId(req.params.id), req.user) });
});

export default router;
