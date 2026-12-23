import { all, exec, get, run, transaction } from '../db/index.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { logAudit, getAuditLog } from './auditService.js';

/* ----------------------------- Mapping ----------------------------- */

/**
 * Ánh xạ trường API (camelCase) <-> cột DB (snake_case).
 * THÊM TRƯỜNG MỚI: thêm 1 dòng ở đây (+ migration + validate.js + form) là đủ cho mọi câu SQL.
 * type: 'bool' => lưu 0/1.
 */
export const FIELDS = [
  ['fullName', 'full_name'],
  ['gender', 'gender'],
  ['aliasName', 'alias_name'],
  ['courtesyName', 'courtesy_name'],
  ['posthumousName', 'posthumous_name'],
  ['hanNomName', 'han_nom_name'],
  ['birthDay', 'birth_day'],
  ['birthMonth', 'birth_month'],
  ['birthYear', 'birth_year'],
  ['isDeceased', 'is_deceased', 'bool'],
  ['deathDay', 'death_day'],
  ['deathMonth', 'death_month'],
  ['deathYear', 'death_year'],
  ['deathLunarDay', 'death_lunar_day'],
  ['deathLunarMonth', 'death_lunar_month'],
  ['deathLunarLeap', 'death_lunar_leap', 'bool'],
  ['memorialHost', 'memorial_host'],
  ['siblingOrder', 'sibling_order'],
  ['hometown', 'hometown'],
  ['occupation', 'occupation'],
  ['phone', 'phone'],
  ['email', 'email'],
  ['burialPlace', 'burial_place'],
  ['burialLat', 'burial_lat'],
  ['burialLng', 'burial_lng'],
  ['avatarMediaId', 'avatar_media_id'],
  ['notes', 'notes'],
];

const COLS = FIELDS.map((f) => f[1]);

/** Chuyển 1 dòng DB (snake_case) sang object API (camelCase). */
export function toPerson(row) {
  if (!row) return null;
  const p = { id: row.id };
  for (const [key, col, type] of FIELDS) {
    p[key] = type === 'bool' ? row[col] === 1 : (row[col] ?? null);
  }
  p.createdAt = row.created_at;
  p.updatedAt = row.updated_at;
  return p;
}

const personParams = (p) =>
  FIELDS.map(([key, , type]) => (type === 'bool' ? (p[key] ? 1 : 0) : p[key] === undefined || p[key] === '' ? null : p[key]));

/** Bản rút gọn dùng trong danh sách quan hệ. */
const toSummary = (p) => ({
  id: p.id,
  fullName: p.fullName,
  gender: p.gender,
  birthYear: p.birthYear,
  isDeceased: p.isDeceased,
});

/* ------------------------------ SQL ----------------------------- */

const SQL = {
  allPersons: 'SELECT * FROM persons ORDER BY id',
  personById: 'SELECT * FROM persons WHERE id = ?',
  allMarriages: 'SELECT person1_id, person2_id, ordinal, note FROM marriages',
  allParentChild: 'SELECT parent_id, child_id FROM parent_child',
  insertPerson: `INSERT INTO persons (${COLS.join(', ')}) VALUES (${COLS.map(() => '?').join(', ')})`,
  insertPersonWithId: `
    INSERT INTO persons (id, ${COLS.join(', ')}, created_at, updated_at)
    VALUES (?, ${COLS.map(() => '?').join(', ')}, COALESCE(?, datetime('now')), COALESCE(?, datetime('now')))`,
  updatePerson: `UPDATE persons SET ${COLS.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`,
  parentsOf: 'SELECT parent_id AS id FROM parent_child WHERE child_id = ?',
  childrenOf: 'SELECT child_id AS id FROM parent_child WHERE parent_id = ?',
  // Sắp theo thứ tự hôn nhân (vợ cả trước), chưa có thứ tự thì để sau
  spousesOf: `
    SELECT id FROM (
      SELECT person2_id AS id, ordinal FROM marriages WHERE person1_id = ?
      UNION ALL SELECT person1_id AS id, ordinal FROM marriages WHERE person2_id = ?
    ) ORDER BY ordinal IS NULL, ordinal, id`,
  marriagesOf: 'SELECT person1_id, person2_id, ordinal, note FROM marriages WHERE person1_id = ? OR person2_id = ?',
  countParents: 'SELECT COUNT(*) AS n FROM parent_child WHERE child_id = ?',
  insertParentChild: 'INSERT OR IGNORE INTO parent_child (parent_id, child_id) VALUES (?, ?)',
  insertMarriage: 'INSERT OR IGNORE INTO marriages (person1_id, person2_id, ordinal, note) VALUES (?, ?, ?, ?)',
  // Tổ tiên của 1 người (đệ quy). Nếu kết quả chứa chính người đó => có vòng lặp.
  ancestorsOf: `
    WITH RECURSIVE anc(id) AS (
      SELECT parent_id FROM parent_child WHERE child_id = ?
      UNION
      SELECT pc.parent_id FROM parent_child pc JOIN anc ON pc.child_id = anc.id
    )
    SELECT id FROM anc`,
};

const ids = (rows) => rows.map((r) => r.id);
const personRow = (id) => get(SQL.personById, [id]);
const parentIdsOf = async (id) => ids(await all(SQL.parentsOf, [id]));
const childIdsOf = async (id) => ids(await all(SQL.childrenOf, [id]));
const spouseIdsOf = async (id) => ids(await all(SQL.spousesOf, [id, id]));

async function personExistsOrThrow(id) {
  const row = await personRow(id);
  if (!row) throw notFound(`Không tìm thấy thành viên #${id}`);
  return row;
}

/* --------------------------- Quyền riêng tư -------------------------- */

/**
 * Che bớt thông tin khi người xem CHƯA đăng nhập:
 *  - luôn ẩn số điện thoại, email;
 *  - nếu bật hideLivingDetails: người còn sống chỉ hiện năm sinh (ẩn ngày/tháng sinh, ghi chú).
 */
export function sanitizePerson(p, { viewer, settings }) {
  if (viewer) return p;
  const out = { ...p, phone: null, email: null };
  if (settings.hideLivingDetails && !p.isDeceased) {
    out.birthDay = null;
    out.birthMonth = null;
    out.notes = null;
  }
  return out;
}

/* ------------------------------- Read ------------------------------- */

/** Toàn bộ dữ liệu để vẽ cây. */
export async function getTreeData() {
  const [persons, marriages, parentChild] = await Promise.all([all(SQL.allPersons), all(SQL.allMarriages), all(SQL.allParentChild)]);
  return {
    persons: persons.map(toPerson),
    marriages: marriages.map((m) => ({ person1Id: m.person1_id, person2Id: m.person2_id, ordinal: m.ordinal, note: m.note })),
    parentChild: parentChild.map((r) => ({ parentId: r.parent_id, childId: r.child_id })),
  };
}

/** Bỏ dấu tiếng Việt + lowercase để tìm kiếm không phân biệt dấu. */
export function normalizeText(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Danh sách thành viên kèm thông tin quan hệ tóm tắt.
 * @param {{ q?: string, gender?: string }} filters
 */
export async function listPersons({ q, gender } = {}) {
  const { persons, marriages, parentChild } = await getTreeData();
  const byId = new Map(persons.map((p) => [p.id, p]));
  const parents = new Map();
  const children = new Map();
  const spouses = new Map();
  const push = (map, k, v) => (map.has(k) ? map.get(k).push(v) : map.set(k, [v]));
  for (const r of parentChild) {
    push(parents, r.childId, r.parentId);
    push(children, r.parentId, r.childId);
  }
  for (const m of [...marriages].sort((a, b) => (a.ordinal ?? 999) - (b.ordinal ?? 999))) {
    push(spouses, m.person1Id, m.person2Id);
    push(spouses, m.person2Id, m.person1Id);
  }

  const query = normalizeText(q);
  const matches = (p) =>
    !query || normalizeText(p.fullName).includes(query) || (p.aliasName && normalizeText(p.aliasName).includes(query));
  return persons
    .filter(matches)
    .filter((p) => !gender || p.gender === gender)
    .map((p) => ({
      ...p,
      parents: (parents.get(p.id) || []).map((id) => toSummary(byId.get(id))),
      spouses: (spouses.get(p.id) || []).map((id) => toSummary(byId.get(id))),
      childCount: (children.get(p.id) || []).length,
    }));
}

/** Map<spouseId, { ordinal, note }> cho các cuộc hôn nhân của 1 người. */
async function marriageInfo(id) {
  const m = new Map();
  for (const r of await all(SQL.marriagesOf, [id, id])) {
    m.set(r.person1_id === id ? r.person2_id : r.person1_id, { ordinal: r.ordinal, note: r.note });
  }
  return m;
}

/** Chi tiết 1 thành viên kèm cha mẹ, vợ/chồng, con cái. */
export async function getPersonDetail(id) {
  const person = toPerson(await personExistsOrThrow(id));
  const load = async (pids) => (await Promise.all(pids.map(personRow))).filter(Boolean).map((r) => toSummary(toPerson(r)));
  const [parentIds, spouseIds, childIds, minfo] = await Promise.all([parentIdsOf(id), spouseIdsOf(id), childIdsOf(id), marriageInfo(id)]);
  return {
    ...person,
    parents: await load(parentIds),
    spouses: (await load(spouseIds)).map((sp) => ({
      ...sp,
      marriageOrdinal: minfo.get(sp.id)?.ordinal ?? null,
      marriageNote: minfo.get(sp.id)?.note ?? null,
    })),
    children: await load(childIds),
  };
}

/** Ảnh chụp đầy đủ trạng thái 1 người (dùng cho nhật ký & khôi phục). */
export async function getSnapshot(id) {
  const row = await personRow(id);
  if (!row) return null;
  return {
    person: toPerson(row),
    parentIds: await parentIdsOf(id),
    spouseIds: await spouseIdsOf(id),
    childIds: await childIdsOf(id),
    spouseNotes: Object.fromEntries([...(await marriageInfo(id))].map(([sid, v]) => [sid, v.note])),
  };
}

/* ------------------------------- Write ------------------------------ */

/**
 * Thay thế các quan hệ của 1 người (chỉ những loại được truyền vào).
 * Phải gọi bên trong transaction.
 */
async function replaceRelations(id, { parentIds, spouseIds, childIds, spouseNotes }) {
  const rel = [...(parentIds || []), ...(spouseIds || []), ...(childIds || [])];
  if (rel.includes(id)) throw badRequest('Không thể tạo quan hệ với chính mình');
  for (const rid of new Set(rel)) {
    if (!(await personRow(rid))) throw badRequest(`Thành viên #${rid} không tồn tại`);
  }

  if (parentIds) {
    await run('DELETE FROM parent_child WHERE child_id = ?', [id]);
    for (const pid of parentIds) await run(SQL.insertParentChild, [pid, id]);
  }
  if (childIds) {
    await run('DELETE FROM parent_child WHERE parent_id = ?', [id]);
    for (const cid of childIds) await run(SQL.insertParentChild, [id, cid]);
  }
  if (spouseIds) {
    // Thứ tự hôn nhân chỉ được đặt khi người này có từ 2 vợ/chồng trở lên (thứ tự trong danh sách gửi lên).
    // Nếu chỉ có 1 (vd sửa từ phía bà vợ hai) thì GIỮ NGUYÊN thứ tự đã lưu, không ghi đè thành 1.
    const prev = await marriageInfo(id);
    await run('DELETE FROM marriages WHERE person1_id = ? OR person2_id = ?', [id, id]);
    for (const [i, sid] of spouseIds.entries()) {
      const old = prev.get(sid);
      const ordinal = spouseIds.length >= 2 ? i + 1 : (old?.ordinal ?? null);
      const note = spouseNotes && spouseNotes.has(sid) ? spouseNotes.get(sid) : (old?.note ?? null);
      await run(SQL.insertMarriage, [Math.min(id, sid), Math.max(id, sid), ordinal, note]);
    }
  } else if (spouseNotes) {
    for (const [sid, note] of spouseNotes) {
      await run('UPDATE marriages SET note = ? WHERE person1_id = ? AND person2_id = ?', [note, Math.min(id, sid), Math.max(id, sid)]);
    }
  }

  // ---- Kiểm tra tính hợp lệ sau khi ghi (lỗi => rollback toàn bộ) ----
  const finalParents = await parentIdsOf(id);
  const finalChildren = await childIdsOf(id);
  const finalSpouses = await spouseIdsOf(id);

  if (finalParents.length > 2) throw badRequest('Mỗi người chỉ có tối đa 2 cha/mẹ');
  for (const cid of finalChildren) {
    if ((await get(SQL.countParents, [cid])).n > 2) {
      const child = await personRow(cid);
      throw badRequest(`"${child.full_name}" đã có đủ 2 cha/mẹ`);
    }
  }
  if (finalSpouses.find((s) => finalParents.includes(s) || finalChildren.includes(s))) {
    throw badRequest('Một người không thể vừa là vợ/chồng vừa là cha mẹ/con');
  }
  if (finalParents.find((p) => finalChildren.includes(p))) throw badRequest('Một người không thể vừa là cha mẹ vừa là con');

  // Đồ thị trước đó không có vòng, nên nếu có vòng mới thì chắc chắn đi qua `id`.
  if (ids(await all(SQL.ancestorsOf, [id])).includes(id)) {
    throw badRequest('Quan hệ không hợp lệ: tạo thành vòng lặp tổ tiên (một người là tổ tiên của chính mình)');
  }
}

/**
 * @param {{ person: object, relations: object }} input  kết quả parsePersonInput
 * @param {object|null} user  người thực hiện (để ghi nhật ký)
 * @param {string} [note]     ghi chú thêm vào nhật ký (vd "duyệt đề xuất #3")
 */
export async function createPerson({ person, relations }, user = null, note = '') {
  const id = await transaction(async () => {
    const newId = (await run(SQL.insertPerson, personParams(person))).lastInsertRowid;
    await replaceRelations(newId, relations);
    await logAudit({
      user,
      action: 'create',
      entityType: 'person',
      entityId: newId,
      summary: `Thêm "${person.fullName}"${note ? ` — ${note}` : ''}`,
      after: await getSnapshot(newId),
    });
    return newId;
  });
  return getPersonDetail(id);
}

export async function updatePerson(id, { person, relations }, user = null, note = '') {
  await personExistsOrThrow(id);
  await transaction(async () => {
    const before = await getSnapshot(id);
    await run(SQL.updatePerson, [...personParams(person), id]);
    await replaceRelations(id, relations);
    await logAudit({
      user,
      action: 'update',
      entityType: 'person',
      entityId: id,
      summary: `Sửa "${person.fullName}"${note ? ` — ${note}` : ''}`,
      before,
      after: await getSnapshot(id),
    });
  });
  return getPersonDetail(id);
}

/** Xoá quan hệ & tham chiếu của 1 người (không dựa vào ON DELETE CASCADE — Turso có thể tắt foreign_keys). */
async function deletePersonRows(id) {
  await run('DELETE FROM parent_child WHERE parent_id = ? OR child_id = ?', [id, id]);
  await run('DELETE FROM marriages WHERE person1_id = ? OR person2_id = ?', [id, id]);
  await run('UPDATE media SET person_id = NULL WHERE person_id = ?', [id]);
  await run('UPDATE posts SET person_id = NULL WHERE person_id = ?', [id]);
  await run('UPDATE users SET person_id = NULL WHERE person_id = ?', [id]);
  await run('DELETE FROM persons WHERE id = ?', [id]);
}

export async function deletePerson(id, user = null, note = '') {
  await personExistsOrThrow(id);
  await transaction(async () => {
    const before = await getSnapshot(id);
    await deletePersonRows(id);
    await logAudit({
      user,
      action: 'delete',
      entityType: 'person',
      entityId: id,
      summary: `Xoá "${before.person.fullName}"${note ? ` — ${note}` : ''}`,
      before,
    });
  });
}

/**
 * Khôi phục 1 thành viên về trạng thái TRƯỚC một mục nhật ký.
 *  - mục "create"  -> xoá người đã được tạo;
 *  - mục update/delete/restore -> đưa thông tin + quan hệ về ảnh chụp `before`
 *    (quan hệ tới người không còn tồn tại sẽ bị bỏ qua).
 */
export async function restoreFromAudit(logId, user) {
  const log = await getAuditLog(logId);
  if (!log || log.entityType !== 'person') throw badRequest('Mục nhật ký này không thể khôi phục');

  if (log.action === 'create') {
    const id = log.entityId;
    if (!(await personRow(id))) throw badRequest('Thành viên này đã bị xoá trước đó');
    await deletePerson(id, user, `khôi phục: huỷ thao tác thêm (nhật ký #${logId})`);
    return { deleted: id };
  }

  const snap = log.before;
  if (!snap?.person) throw badRequest('Mục nhật ký không có dữ liệu để khôi phục');
  const id = snap.person.id;
  const existing = async (list) => {
    const out = [];
    for (const pid of list) if (await personRow(pid)) out.push(pid);
    return out;
  };

  await transaction(async () => {
    const before = await getSnapshot(id);
    if (before) await run(SQL.updatePerson, [...personParams(snap.person), id]);
    else await run(SQL.insertPersonWithId, [id, ...personParams(snap.person), snap.person.createdAt, null]);
    await replaceRelations(id, {
      parentIds: await existing(snap.parentIds),
      spouseIds: await existing(snap.spouseIds),
      childIds: await existing(snap.childIds),
      spouseNotes: snap.spouseNotes ? new Map(Object.entries(snap.spouseNotes).map(([k, v]) => [Number(k), v])) : undefined,
    });
    await logAudit({
      user,
      action: 'restore',
      entityType: 'person',
      entityId: id,
      summary: `Khôi phục "${snap.person.fullName}" về trạng thái trước nhật ký #${logId}`,
      before,
      after: await getSnapshot(id),
    });
  });
  return getPersonDetail(id);
}

/* ----------------------------- Import ----------------------------- */

/** Ghi lại toàn bộ persons + quan hệ (dùng trong backupService, đã nằm trong transaction). */
export async function importPersonsRaw(persons, marriages, parentChild) {
  await exec("DELETE FROM parent_child; DELETE FROM marriages; DELETE FROM persons; DELETE FROM sqlite_sequence WHERE name = 'persons';");
  for (const p of persons) {
    if (!Number.isInteger(p.id) || !p.fullName || !String(p.fullName).trim()) {
      throw badRequest(`Bản ghi không hợp lệ trong file: ${JSON.stringify(p).slice(0, 100)}`);
    }
    await run(SQL.insertPersonWithId, [
      p.id,
      ...personParams({ ...p, fullName: String(p.fullName).trim() }),
      p.createdAt ?? null,
      p.updatedAt ?? null,
    ]);
  }
  for (const m of marriages) {
    const a = Math.min(m.person1Id, m.person2Id);
    const b = Math.max(m.person1Id, m.person2Id);
    if (a !== b) await run(SQL.insertMarriage, [a, b, m.ordinal ?? null, m.note ?? null]);
  }
  for (const r of parentChild) await run(SQL.insertParentChild, [r.parentId, r.childId]);
}
