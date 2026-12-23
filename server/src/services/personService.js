import { db, transaction } from '../db/index.js';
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

/* ------------------------------ Queries ----------------------------- */

const stmt = {
  allPersons: db.prepare('SELECT * FROM persons ORDER BY id'),
  personById: db.prepare('SELECT * FROM persons WHERE id = ?'),
  allMarriages: db.prepare('SELECT person1_id, person2_id, ordinal, note FROM marriages'),
  allParentChild: db.prepare('SELECT parent_id, child_id FROM parent_child'),
  insertPerson: db.prepare(`INSERT INTO persons (${COLS.join(', ')}) VALUES (${COLS.map(() => '?').join(', ')})`),
  insertPersonWithId: db.prepare(`
    INSERT INTO persons (id, ${COLS.join(', ')}, created_at, updated_at)
    VALUES (?, ${COLS.map(() => '?').join(', ')}, COALESCE(?, datetime('now')), COALESCE(?, datetime('now')))`),
  updatePerson: db.prepare(`
    UPDATE persons SET ${COLS.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`),
  deletePerson: db.prepare('DELETE FROM persons WHERE id = ?'),

  parentsOf: db.prepare('SELECT parent_id AS id FROM parent_child WHERE child_id = ?'),
  childrenOf: db.prepare('SELECT child_id AS id FROM parent_child WHERE parent_id = ?'),
  // Sắp theo thứ tự hôn nhân (vợ cả trước), chưa có thứ tự thì để sau
  spousesOf: db.prepare(`
    SELECT id FROM (
      SELECT person2_id AS id, ordinal FROM marriages WHERE person1_id = ?
      UNION ALL SELECT person1_id AS id, ordinal FROM marriages WHERE person2_id = ?
    ) ORDER BY ordinal IS NULL, ordinal, id`),
  marriagesOf: db.prepare('SELECT person1_id, person2_id, ordinal, note FROM marriages WHERE person1_id = ? OR person2_id = ?'),
  countParents: db.prepare('SELECT COUNT(*) AS n FROM parent_child WHERE child_id = ?'),

  deleteParentsOf: db.prepare('DELETE FROM parent_child WHERE child_id = ?'),
  deleteChildrenOf: db.prepare('DELETE FROM parent_child WHERE parent_id = ?'),
  deleteSpousesOf: db.prepare('DELETE FROM marriages WHERE person1_id = ? OR person2_id = ?'),
  insertParentChild: db.prepare('INSERT OR IGNORE INTO parent_child (parent_id, child_id) VALUES (?, ?)'),
  insertMarriage: db.prepare('INSERT OR IGNORE INTO marriages (person1_id, person2_id, ordinal, note) VALUES (?, ?, ?, ?)'),

  // Tổ tiên của 1 người (đệ quy). Nếu kết quả chứa chính người đó => có vòng lặp.
  ancestorsOf: db.prepare(`
    WITH RECURSIVE anc(id) AS (
      SELECT parent_id FROM parent_child WHERE child_id = ?
      UNION
      SELECT pc.parent_id FROM parent_child pc JOIN anc ON pc.child_id = anc.id
    )
    SELECT id FROM anc`),
};

const ids = (rows) => rows.map((r) => r.id);

function personExistsOrThrow(id) {
  const row = stmt.personById.get(id);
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
export function getTreeData() {
  return {
    persons: stmt.allPersons.all().map(toPerson),
    marriages: stmt.allMarriages.all().map((m) => ({ person1Id: m.person1_id, person2Id: m.person2_id, ordinal: m.ordinal, note: m.note })),
    parentChild: stmt.allParentChild.all().map((r) => ({ parentId: r.parent_id, childId: r.child_id })),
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
export function listPersons({ q, gender } = {}) {
  const { persons, marriages, parentChild } = getTreeData();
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
    !query ||
    normalizeText(p.fullName).includes(query) ||
    (p.aliasName && normalizeText(p.aliasName).includes(query));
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

/** Chi tiết 1 thành viên kèm cha mẹ, vợ/chồng, con cái. */
export function getPersonDetail(id) {
  const person = toPerson(personExistsOrThrow(id));
  const load = (rows) => ids(rows).map((pid) => toSummary(toPerson(stmt.personById.get(pid))));
  const minfo = marriageInfo(id);
  return {
    ...person,
    parents: load(stmt.parentsOf.all(id)),
    spouses: load(stmt.spousesOf.all(id, id)).map((sp) => ({
      ...sp,
      marriageOrdinal: minfo.get(sp.id)?.ordinal ?? null,
      marriageNote: minfo.get(sp.id)?.note ?? null,
    })),
    children: load(stmt.childrenOf.all(id)),
  };
}

/** Map<spouseId, { ordinal, note }> cho các cuộc hôn nhân của 1 người. */
function marriageInfo(id) {
  const m = new Map();
  for (const r of stmt.marriagesOf.all(id, id)) {
    m.set(r.person1_id === id ? r.person2_id : r.person1_id, { ordinal: r.ordinal, note: r.note });
  }
  return m;
}

/** Ảnh chụp đầy đủ trạng thái 1 người (dùng cho nhật ký & khôi phục). */
export function getSnapshot(id) {
  const row = stmt.personById.get(id);
  if (!row) return null;
  return {
    person: toPerson(row),
    parentIds: ids(stmt.parentsOf.all(id)),
    spouseIds: ids(stmt.spousesOf.all(id, id)),
    childIds: ids(stmt.childrenOf.all(id)),
    spouseNotes: Object.fromEntries([...marriageInfo(id)].map(([sid, v]) => [sid, v.note])),
  };
}

/* ------------------------------- Write ------------------------------ */

/**
 * Thay thế các quan hệ của 1 người (chỉ những loại được truyền vào).
 * Phải gọi bên trong transaction.
 */
function replaceRelations(id, { parentIds, spouseIds, childIds, spouseNotes }) {
  const all = [...(parentIds || []), ...(spouseIds || []), ...(childIds || [])];
  if (all.includes(id)) throw badRequest('Không thể tạo quan hệ với chính mình');
  for (const rid of new Set(all)) {
    if (!stmt.personById.get(rid)) throw badRequest(`Thành viên #${rid} không tồn tại`);
  }

  if (parentIds) {
    stmt.deleteParentsOf.run(id);
    for (const pid of parentIds) stmt.insertParentChild.run(pid, id);
  }
  if (childIds) {
    stmt.deleteChildrenOf.run(id);
    for (const cid of childIds) stmt.insertParentChild.run(id, cid);
  }
  if (spouseIds) {
    // Thứ tự hôn nhân chỉ được đặt khi người này có từ 2 vợ/chồng trở lên (thứ tự trong danh sách gửi lên).
    // Nếu chỉ có 1 (vd sửa từ phía bà vợ hai) thì GIỮ NGUYÊN thứ tự đã lưu, không ghi đè thành 1.
    const prev = marriageInfo(id);
    stmt.deleteSpousesOf.run(id, id);
    spouseIds.forEach((sid, i) => {
      const old = prev.get(sid);
      const ordinal = spouseIds.length >= 2 ? i + 1 : (old?.ordinal ?? null);
      const note = spouseNotes && spouseNotes.has(sid) ? spouseNotes.get(sid) : (old?.note ?? null);
      stmt.insertMarriage.run(Math.min(id, sid), Math.max(id, sid), ordinal, note);
    });
  } else if (spouseNotes) {
    for (const [sid, note] of spouseNotes) {
      db.prepare('UPDATE marriages SET note = ? WHERE person1_id = ? AND person2_id = ?').run(note, Math.min(id, sid), Math.max(id, sid));
    }
  }

  // ---- Kiểm tra tính hợp lệ sau khi ghi (lỗi => rollback toàn bộ) ----
  const finalParents = ids(stmt.parentsOf.all(id));
  const finalChildren = ids(stmt.childrenOf.all(id));
  const finalSpouses = ids(stmt.spousesOf.all(id, id));

  if (finalParents.length > 2) throw badRequest('Mỗi người chỉ có tối đa 2 cha/mẹ');
  for (const cid of finalChildren) {
    if (stmt.countParents.get(cid).n > 2) {
      const child = stmt.personById.get(cid);
      throw badRequest(`"${child.full_name}" đã có đủ 2 cha/mẹ`);
    }
  }
  const overlap = finalSpouses.find((s) => finalParents.includes(s) || finalChildren.includes(s));
  if (overlap) throw badRequest('Một người không thể vừa là vợ/chồng vừa là cha mẹ/con');
  const parentAndChild = finalParents.find((p) => finalChildren.includes(p));
  if (parentAndChild) throw badRequest('Một người không thể vừa là cha mẹ vừa là con');

  // Đồ thị trước đó không có vòng, nên nếu có vòng mới thì chắc chắn đi qua `id`.
  if (ids(stmt.ancestorsOf.all(id)).includes(id)) {
    throw badRequest('Quan hệ không hợp lệ: tạo thành vòng lặp tổ tiên (một người là tổ tiên của chính mình)');
  }
}

/**
 * @param {{ person: object, relations: object }} input  kết quả parsePersonInput
 * @param {object|null} user  người thực hiện (để ghi nhật ký)
 * @param {string} [note]     ghi chú thêm vào nhật ký (vd "duyệt đề xuất #3")
 */
export function createPerson({ person, relations }, user = null, note = '') {
  const id = transaction(() => {
    const newId = Number(stmt.insertPerson.run(...personParams(person)).lastInsertRowid);
    replaceRelations(newId, relations);
    logAudit({
      user,
      action: 'create',
      entityType: 'person',
      entityId: newId,
      summary: `Thêm "${person.fullName}"${note ? ` — ${note}` : ''}`,
      after: getSnapshot(newId),
    });
    return newId;
  });
  return getPersonDetail(id);
}

export function updatePerson(id, { person, relations }, user = null, note = '') {
  personExistsOrThrow(id);
  transaction(() => {
    const before = getSnapshot(id);
    stmt.updatePerson.run(...personParams(person), id);
    replaceRelations(id, relations);
    logAudit({
      user,
      action: 'update',
      entityType: 'person',
      entityId: id,
      summary: `Sửa "${person.fullName}"${note ? ` — ${note}` : ''}`,
      before,
      after: getSnapshot(id),
    });
  });
  return getPersonDetail(id);
}

export function deletePerson(id, user = null, note = '') {
  personExistsOrThrow(id);
  transaction(() => {
    const before = getSnapshot(id);
    stmt.deletePerson.run(id); // ON DELETE CASCADE xoá luôn các quan hệ
    logAudit({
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
export function restoreFromAudit(logId, user) {
  const log = getAuditLog(logId);
  if (!log || log.entityType !== 'person') throw badRequest('Mục nhật ký này không thể khôi phục');

  if (log.action === 'create') {
    const id = log.entityId;
    if (!stmt.personById.get(id)) throw badRequest('Thành viên này đã bị xoá trước đó');
    deletePerson(id, user, `khôi phục: huỷ thao tác thêm (nhật ký #${logId})`);
    return { deleted: id };
  }

  const snap = log.before;
  if (!snap?.person) throw badRequest('Mục nhật ký không có dữ liệu để khôi phục');
  const id = snap.person.id;
  const exists = (pid) => !!stmt.personById.get(pid);

  transaction(() => {
    const before = getSnapshot(id);
    if (before) stmt.updatePerson.run(...personParams(snap.person), id);
    else stmt.insertPersonWithId.run(id, ...personParams(snap.person), snap.person.createdAt, null);
    replaceRelations(id, {
      parentIds: snap.parentIds.filter(exists),
      spouseIds: snap.spouseIds.filter(exists),
      childIds: snap.childIds.filter(exists),
      spouseNotes: snap.spouseNotes ? new Map(Object.entries(snap.spouseNotes).map(([k, v]) => [Number(k), v])) : undefined,
    });
    logAudit({
      user,
      action: 'restore',
      entityType: 'person',
      entityId: id,
      summary: `Khôi phục "${snap.person.fullName}" về trạng thái trước nhật ký #${logId}`,
      before,
      after: getSnapshot(id),
    });
  });
  return getPersonDetail(id);
}

/* ----------------------------- Import ----------------------------- */

/** Ghi lại toàn bộ persons + quan hệ (dùng trong backupService, đã nằm trong transaction). */
export function importPersonsRaw(persons, marriages, parentChild) {
  db.exec('DELETE FROM parent_child; DELETE FROM marriages; DELETE FROM persons;');
  db.exec("DELETE FROM sqlite_sequence WHERE name = 'persons'");
  for (const p of persons) {
    if (!Number.isInteger(p.id) || !p.fullName || !String(p.fullName).trim()) {
      throw badRequest(`Bản ghi không hợp lệ trong file: ${JSON.stringify(p).slice(0, 100)}`);
    }
    stmt.insertPersonWithId.run(p.id, ...personParams({ ...p, fullName: String(p.fullName).trim() }), p.createdAt ?? null, p.updatedAt ?? null);
  }
  for (const m of marriages) {
    const a = Math.min(m.person1Id, m.person2Id);
    const b = Math.max(m.person1Id, m.person2Id);
    if (a !== b) stmt.insertMarriage.run(a, b, m.ordinal ?? null, m.note ?? null);
  }
  for (const r of parentChild) stmt.insertParentChild.run(r.parentId, r.childId);
}
