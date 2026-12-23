import { all, get, run, transaction } from '../db/index.js';
import { badRequest, forbidden, notFound } from '../utils/httpError.js';
import { parseEnum, parsePersonInput, parseText, throwIfErrors } from '../utils/validate.js';
import { createPerson, deletePerson, getPersonDetail, updatePerson } from './personService.js';

const SELECT = `
  SELECT pr.*, u.username, u.display_name, r.username AS reviewer_name
  FROM proposals pr
  LEFT JOIN users u ON u.id = pr.user_id
  LEFT JOIN users r ON r.id = pr.reviewed_by`;

const byId = (id) => get(`${SELECT} WHERE pr.id = ?`, [id]);
const setReview = (status, reviewerId, note, id) =>
  run(`UPDATE proposals SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'), review_note = ? WHERE id = ?`, [
    status,
    reviewerId,
    note ?? null,
    id,
  ]);

async function toProposal(row, { withCurrent = false } = {}) {
  if (!row) return null;
  const p = {
    id: row.id,
    userId: row.user_id,
    username: row.display_name || row.username || '(đã xoá)',
    action: row.action,
    personId: row.person_id,
    payload: row.payload ? JSON.parse(row.payload) : null,
    note: row.note,
    status: row.status,
    reviewedBy: row.reviewer_name ?? null,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note,
    createdAt: row.created_at,
  };
  if (withCurrent && row.person_id) {
    try {
      p.current = await getPersonDetail(row.person_id);
    } catch {
      p.current = null; // người đó đã bị xoá
    }
  }
  return p;
}

export const countPendingProposals = async () => (await get("SELECT COUNT(*) AS n FROM proposals WHERE status = 'pending'")).n;

/** Admin thấy tất cả; người khác chỉ thấy đề xuất của mình. */
export async function listProposals({ status, user }) {
  const where = [];
  const params = [];
  if (status) {
    where.push('pr.status = ?');
    params.push(status);
  }
  if (user.role !== 'admin') {
    where.push('pr.user_id = ?');
    params.push(user.id);
  }
  const rows = await all(
    `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY pr.status = 'pending' DESC, pr.id DESC LIMIT 200`,
    params,
  );
  return Promise.all(rows.map((r) => toProposal(r, { withCurrent: true })));
}

export async function createProposal(body = {}, user) {
  const errors = {};
  const action = parseEnum(body.action, 'action', 'Loại đề xuất', ['create', 'update', 'delete'], errors);
  const note = parseText(body.note, 'note', 'Ghi chú', 2000, errors);
  throwIfErrors(errors);
  if (!action) throw badRequest('Thiếu loại đề xuất');

  let personId = null;
  if (action !== 'create') {
    personId = Number(body.personId);
    if (!Number.isInteger(personId) || !(await get('SELECT 1 AS ok FROM persons WHERE id = ?', [personId]))) {
      throw badRequest('Thành viên không tồn tại');
    }
  }
  let payload = null;
  if (action !== 'delete') {
    parsePersonInput(body.data); // kiểm tra ngay để báo lỗi sớm cho người gửi
    payload = JSON.stringify(body.data);
  }
  const { lastInsertRowid: id } = await run('INSERT INTO proposals (user_id, action, person_id, payload, note) VALUES (?, ?, ?, ?, ?)', [
    user.id,
    action,
    personId,
    payload,
    note,
  ]);
  return toProposal(await byId(id), { withCurrent: true });
}

export async function approveProposal(id, reviewer, reviewNote) {
  const pr = await toProposal(await byId(id));
  if (!pr) throw notFound('Không tìm thấy đề xuất');
  if (pr.status !== 'pending') throw badRequest('Đề xuất này đã được xử lý');
  const note = `duyệt đề xuất #${id} của ${pr.username}`;

  return transaction(async () => {
    let result = null;
    if (pr.action === 'create') result = await createPerson(parsePersonInput(pr.payload), reviewer, note);
    else if (pr.action === 'update') result = await updatePerson(pr.personId, parsePersonInput(pr.payload), reviewer, note);
    else await deletePerson(pr.personId, reviewer, note);
    await setReview('approved', reviewer.id, reviewNote, id);
    return { proposal: await toProposal(await byId(id)), person: result };
  });
}

export async function rejectProposal(id, reviewer, reviewNote) {
  const pr = await toProposal(await byId(id));
  if (!pr) throw notFound('Không tìm thấy đề xuất');
  if (pr.status !== 'pending') throw badRequest('Đề xuất này đã được xử lý');
  await setReview('rejected', reviewer.id, reviewNote, id);
  return toProposal(await byId(id));
}

/** Người gửi tự huỷ đề xuất đang chờ. */
export async function cancelProposal(id, user) {
  const pr = await toProposal(await byId(id));
  if (!pr) throw notFound('Không tìm thấy đề xuất');
  if (pr.userId !== user.id && user.role !== 'admin') throw forbidden();
  if (pr.status !== 'pending') throw badRequest('Đề xuất này đã được xử lý');
  await run('DELETE FROM proposals WHERE id = ?', [id]);
}
