import { Router } from 'express';
import { requireViewer } from '../middleware/auth.js';
import { getTreeData, sanitizePerson } from '../services/personService.js';

const router = Router();

// Trả toàn bộ dữ liệu thô; việc dựng cây (layout) do frontend đảm nhiệm (client/src/components/FamilyTree/buildTree.js).
router.get('/', requireViewer, async (req, res) => {
  const data = await getTreeData();
  const ctx = { viewer: req.user, settings: req.settings };
  res.json({ data: { ...data, persons: data.persons.map((p) => sanitizePerson(p, ctx)) } });
});

export default router;
