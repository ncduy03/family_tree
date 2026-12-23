import { Router } from 'express';
import { requireEditor, requireViewer } from '../middleware/auth.js';
import * as service from '../services/personService.js';
import { parseId, parsePersonInput } from '../utils/validate.js';

const router = Router();

// ---- Xem (công khai hoặc cần đăng nhập nếu gia phả riêng tư) ----
router.get('/', requireViewer, (req, res) => {
  const { q, gender } = req.query;
  const ctx = { viewer: req.user, settings: req.settings };
  res.json({ data: service.listPersons({ q, gender }).map((p) => service.sanitizePerson(p, ctx)) });
});

router.get('/:id', requireViewer, (req, res) => {
  const ctx = { viewer: req.user, settings: req.settings };
  res.json({ data: service.sanitizePerson(service.getPersonDetail(parseId(req.params.id)), ctx) });
});

// ---- Sửa trực tiếp (quản trị / biên tập). Thành viên thường dùng /api/proposals ----
router.post('/', requireEditor, (req, res) => {
  res.status(201).json({ data: service.createPerson(parsePersonInput(req.body), req.user) });
});

router.put('/:id', requireEditor, (req, res) => {
  res.json({ data: service.updatePerson(parseId(req.params.id), parsePersonInput(req.body), req.user) });
});

router.delete('/:id', requireEditor, (req, res) => {
  service.deletePerson(parseId(req.params.id), req.user);
  res.status(204).end();
});

export default router;
