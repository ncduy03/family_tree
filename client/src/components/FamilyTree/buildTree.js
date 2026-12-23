/**
 * Dựng cấu trúc cây hiển thị từ dữ liệu phẳng của API /api/tree.
 *
 * Mỗi node = 1 "đơn vị gia đình": người chính + các vợ/chồng + danh sách con.
 *   {
 *     key: 'p-12',            // khoá duy nhất (dùng cho collapse & React key)
 *     person,                 // người chính
 *     generation,             // đời thứ mấy (gốc = 1)
 *     isRef,                  // true nếu người này đã được vẽ ở chỗ khác -> chỉ hiện thẻ tham chiếu
 *     spouses: [{ person, isRef }],
 *     children: [node],
 *     parentLabel?: string,   // vd "Con với bà Lê Thị Bình" khi có nhiều vợ/chồng
 *   }
 *
 * Quy tắc:
 *  - Gốc (root) = người không có cha mẹ VÀ không có vợ/chồng nào có cha mẹ trong cây
 *    (người "dâu/rể" sẽ hiện cạnh vợ/chồng thay vì làm gốc riêng).
 *  - Trong 1 cặp vợ chồng đều là gốc, ưu tiên người nam làm người chính (theo phả hệ nội).
 *  - Mỗi người chỉ được vẽ đầy đủ 1 lần; lần sau hiện thẻ tham chiếu (isRef) — xảy ra khi
 *    hai nhánh trong họ kết hôn với nhau.
 *  - Con được sắp xếp theo: thứ tự trong gia đình -> năm/tháng/ngày sinh -> id.
 */

const getList = (map, key) => map.get(key) || [];
const push = (map, key, value) => (map.has(key) ? map.get(key).push(value) : map.set(key, [value]));

export function buildIndex({ persons, marriages, parentChild }) {
  const byId = new Map(persons.map((p) => [p.id, p]));
  const parents = new Map();
  const children = new Map();
  const spouses = new Map();
  for (const r of parentChild) {
    push(parents, r.childId, r.parentId);
    push(children, r.parentId, r.childId);
  }
  const marriageInfo = new Map(); // "a-b" (a<b) -> { ordinal, note }
  for (const m of marriages) {
    push(spouses, m.person1Id, m.person2Id);
    push(spouses, m.person2Id, m.person1Id);
    marriageInfo.set(`${Math.min(m.person1Id, m.person2Id)}-${Math.max(m.person1Id, m.person2Id)}`, {
      ordinal: m.ordinal ?? null,
      note: m.note ?? null,
    });
  }
  const marriageOf = (a, b) => marriageInfo.get(`${Math.min(a, b)}-${Math.max(a, b)}`) || { ordinal: null, note: null };
  // Vợ/chồng sắp theo thứ tự hôn nhân (vợ cả trước); chưa có thứ tự thì theo năm sinh
  for (const [id, list] of spouses) {
    list.sort((x, y) => {
      const ox = marriageOf(id, x).ordinal ?? 999;
      const oy = marriageOf(id, y).ordinal ?? 999;
      return ox - oy || comparePersons(byId.get(x), byId.get(y));
    });
  }
  return {
    byId,
    parentsOf: (id) => getList(parents, id),
    childrenOf: (id) => getList(children, id),
    spousesOf: (id) => getList(spouses, id),
    marriageOf,
  };
}

const num = (v, fallback) => (v == null ? fallback : v);

export function comparePersons(a, b) {
  return (
    num(a.siblingOrder, 999) - num(b.siblingOrder, 999) ||
    num(a.birthYear, 99999) - num(b.birthYear, 99999) ||
    num(a.birthMonth, 13) - num(b.birthMonth, 13) ||
    num(a.birthDay, 32) - num(b.birthDay, 32) ||
    a.id - b.id
  );
}

// Nhãn ngắn để vừa thẻ: "bà Bình" (gọi theo tên, từ cuối của họ tên)
const honorific = (p) => (p.gender === 'female' ? 'bà ' : p.gender === 'male' ? 'ông ' : '');
const shortName = (p) => p.fullName.trim().split(/\s+/).pop();

// rootGeneration: số đời thật của người gốc khi xem theo nhánh (để nhãn "Đời N" không bị đánh lại từ 1)
export function buildForest(data, rootId = null, rootGeneration = 1) {
  const idx = buildIndex(data);
  const { byId, parentsOf, childrenOf, spousesOf } = idx;
  const placed = new Set();
  let refSeq = 0;

  function build(id, generation) {
    const person = byId.get(id);
    if (placed.has(id)) {
      return { key: `ref-${id}-${refSeq++}`, person, generation, isRef: true, spouses: [], children: [] };
    }
    placed.add(id);

    // Đã sắp theo thứ tự hôn nhân trong buildIndex (vợ cả, vợ hai...)
    const allSpouses = spousesOf(id).map((sid) => byId.get(sid));
    const newSpouses = allSpouses.filter((s) => !placed.has(s.id));
    newSpouses.forEach((s) => placed.add(s.id));
    const multi = allSpouses.length > 1;

    // Con của người chính + con riêng của vợ/chồng được vẽ tại đây.
    const childIds = new Set(childrenOf(id));
    newSpouses.forEach((s) => childrenOf(s.id).forEach((c) => childIds.add(c)));

    // motherIndex: con của bà thứ mấy (1-based) trong allSpouses; 0 = không rõ mẹ/cha còn lại.
    // Khi có nhiều vợ/chồng: gom con theo mẹ (con bà cả trước, rồi bà hai...), trong nhóm theo thứ tự sinh.
    const groupOf = (kid) => {
      const kp = parentsOf(kid.id);
      const idx = allSpouses.findIndex((s) => kp.includes(s.id));
      return idx + 1;
    };
    const kids = [...childIds]
      .map((c) => byId.get(c))
      .sort((a, b) => (multi ? groupOf(a) - groupOf(b) : 0) || comparePersons(a, b));

    const children = kids.map((kid) => {
      const node = build(kid.id, generation + 1);
      const kidParents = parentsOf(kid.id);
      const others = kidParents.filter((pid) => pid !== id).map((pid) => byId.get(pid));
      node.motherIndex = allSpouses.length ? groupOf(kid) : 0;
      node.motherGroups = multi; // cha/mẹ có nhiều vợ/chồng -> hiện huy hiệu số trên thẻ con
      if (!kidParents.includes(id)) {
        node.parentLabel = `Con riêng ${others.map((o) => honorific(o) + shortName(o)).join(' & ')}`;
      } else if (multi && others.length) {
        node.parentLabel = `Con ${others.map((o) => honorific(o) + shortName(o)).join(' & ')}`;
      }
      return node;
    });

    return {
      key: `p-${id}`,
      person,
      generation,
      isRef: false,
      spouses: allSpouses.map((s) => ({ person: s, isRef: !newSpouses.includes(s), note: idx.marriageOf(id, s.id).note })),
      children,
    };
  }

  if (rootId != null && byId.has(rootId)) return [build(rootId, rootGeneration)];

  // Đếm số hậu duệ để nhánh lớn hiện trước.
  const descCache = new Map();
  const countDesc = (id, seen = new Set()) => {
    if (descCache.has(id)) return descCache.get(id);
    if (seen.has(id)) return 0;
    seen.add(id);
    const n = childrenOf(id).reduce((s, c) => s + 1 + countDesc(c, seen), 0);
    descCache.set(id, n);
    return n;
  };
  const familySize = (p) => countDesc(p.id) + spousesOf(p.id).reduce((s, sid) => s + countDesc(sid), 0);

  const isRoot = (p) => parentsOf(p.id).length === 0 && spousesOf(p.id).every((sid) => parentsOf(sid).length === 0);
  const roots = data.persons.filter(isRoot).sort((a, b) => familySize(b) - familySize(a) || comparePersons(a, b));

  const forest = [];
  for (const r of roots) {
    if (placed.has(r.id)) continue;
    let head = r;
    if (r.gender !== 'male') {
      const maleSpouse = spousesOf(r.id)
        .map((sid) => byId.get(sid))
        .find((s) => s.gender === 'male' && !placed.has(s.id));
      if (maleSpouse) head = maleSpouse;
    }
    forest.push(build(head.id, 1));
  }
  // An toàn: ai chưa được vẽ (dữ liệu bất thường) thì thêm làm gốc riêng.
  for (const p of data.persons) {
    if (!placed.has(p.id)) forest.push(build(p.id, 1));
  }
  return forest;
}

/**
 * Map<personId, đời> theo cây toàn bộ dòng họ (đời 1 = gốc). Dâu/rể mang cùng đời với vợ/chồng.
 * Dùng chung cho phả đồ (số đời thật khi xem theo nhánh) và trang quản trị (cột "Đời").
 */
export function generationMap(forest) {
  const m = new Map();
  const walk = (n) => {
    if (n.isRef) return;
    if (!m.has(n.person.id)) m.set(n.person.id, n.generation);
    n.spouses.forEach((s) => {
      if (!s.isRef && !m.has(s.person.id)) m.set(s.person.id, n.generation);
    });
    n.children.forEach(walk);
  };
  forest.forEach(walk);
  return m;
}

/** Tìm đường đi (danh sách key node) từ gốc tới node chứa personId (là người chính hoặc vợ/chồng). */
export function findPath(forest, personId) {
  const walk = (node, path) => {
    if (node.isRef) return null;
    const here = [...path, node.key];
    if (node.person.id === personId || node.spouses.some((s) => !s.isRef && s.person.id === personId)) return here;
    for (const c of node.children) {
      const r = walk(c, here);
      if (r) return r;
    }
    return null;
  };
  for (const root of forest) {
    const r = walk(root, []);
    if (r) return r;
  }
  return null;
}

/** Tất cả key node có con (dùng cho "thu gọn tất cả"). */
export function collectParentKeys(forest, minGeneration = 1) {
  const keys = [];
  const walk = (n) => {
    if (n.children.length && n.generation >= minGeneration) keys.push(n.key);
    n.children.forEach(walk);
  };
  forest.forEach(walk);
  return keys;
}

export function maxGeneration(forest) {
  let max = 0;
  const walk = (n) => {
    max = Math.max(max, n.generation);
    n.children.forEach(walk);
  };
  forest.forEach(walk);
  return max;
}
