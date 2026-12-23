/**
 * Dữ liệu mẫu nhiều đời cho dòng họ Nguyễn Công.
 *   npm run seed:generations
 *
 * 1. Tìm người gốc hiện tại của dòng họ (không có cha mẹ, nhiều hậu duệ nhất).
 * 2. Thêm tổ tiên phía trên người gốc cho đủ TARGET đời (mỗi đời: cha + mẹ, thêm vài anh chị em,
 *    một số người có vợ/chồng và con -> nhánh phụ). Có 1 đời "một ông hai bà" để minh hoạ.
 * 3. Cặp vợ chồng nào chưa có con chung thì thêm 1–2 con (bỏ qua cặp còn quá trẻ).
 * 4. Đổi tên toàn bộ NAM GIỚI CÙNG HUYẾT THỐNG thành "Nguyễn Công <tên>" (con gái giữ "Nguyễn Thị", dâu/rể giữ nguyên).
 *
 * Chạy lại an toàn: nếu đã đủ số đời thì chỉ thực hiện bước đổi tên.
 * Số ngẫu nhiên có hạt giống cố định -> lần nào chạy trên cùng dữ liệu cũng ra cùng kết quả.
 */
import { db, transaction } from './local-sync.js';
import { logAuditSync as logAudit } from './local-sync.js';

const TARGET = 20;
const CLAN = 'Nguyễn Công';

/* ---------- Ngẫu nhiên có hạt giống ---------- */
let seed = 20261223;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const MALE = ['Thành', 'Đạt', 'Hiếu', 'Trung', 'Nghĩa', 'Lễ', 'Trí', 'Tín', 'Thiện', 'Khiêm', 'Cẩn', 'Tường', 'Quang', 'Vinh',
  'Hiển', 'Kiên', 'Lâm', 'Toàn', 'Khải', 'Hoà', 'Thịnh', 'Tài', 'Phú', 'Quý', 'Chính', 'Doãn', 'Uy', 'Mậu', 'Diễn', 'Khoa',
  'Bính', 'Đĩnh', 'Hoằng', 'Tiến', 'Nhân', 'Cương', 'Khánh', 'Sơn', 'Tùng', 'Bách'];
const FEMALE = ['Thục', 'Hiền', 'Duyên', 'Hạnh', 'Nết', 'Na', 'Mận', 'Đào', 'Liên', 'Sen', 'Huệ', 'Thoa', 'Nhài', 'Gấm', 'Lụa',
  'Mai', 'Lan', 'Quế', 'Trinh', 'Tâm', 'Thuận', 'Yên', 'Nga', 'Uyên'];
const SURNAMES = ['Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Đinh', 'Trịnh', 'Phan'];
const ALIAS = ['Cụ Cả', 'Cụ Đồ', 'Cụ Lý', 'Cụ Chánh', 'Cụ Hàn', 'Cụ Bá', 'Cụ Cử', 'Cụ Tú'];
const JOBS = ['Làm ruộng', 'Thầy đồ', 'Lý trưởng', 'Thợ mộc', 'Lang y', 'Đỗ Tú tài', 'Đỗ Cử nhân', 'Buôn bán', 'Chánh tổng', 'Thợ rèn'];
const PLACES = ['Nghĩa trang làng Hành Thiện', 'Xứ đồng Cửa Chùa', 'Gò Tổ, làng Hành Thiện', 'Nghĩa trang họ Nguyễn Công'];

/* ---------- Đọc đồ thị hiện tại ---------- */
function loadGraph() {
  const persons = new Map(db.prepare('SELECT * FROM persons').all().map((p) => [p.id, p]));
  const parents = new Map();
  const children = new Map();
  const spouses = new Map();
  const push = (m, k, v) => (m.has(k) ? m.get(k).push(v) : m.set(k, [v]));
  for (const r of db.prepare('SELECT parent_id, child_id FROM parent_child').all()) {
    push(parents, r.child_id, r.parent_id);
    push(children, r.parent_id, r.child_id);
  }
  for (const r of db.prepare('SELECT person1_id, person2_id FROM marriages').all()) {
    push(spouses, r.person1_id, r.person2_id);
    push(spouses, r.person2_id, r.person1_id);
  }
  const get = (m, k) => m.get(k) || [];
  return { persons, parentsOf: (id) => get(parents, id), childrenOf: (id) => get(children, id), spousesOf: (id) => get(spouses, id) };
}

function findRoot(g) {
  const desc = (id, seen = new Set()) => {
    if (seen.has(id)) return 0;
    seen.add(id);
    return g.childrenOf(id).reduce((s, c) => s + 1 + desc(c, seen), 0);
  };
  const candidates = [...g.persons.values()].filter(
    (p) => !g.parentsOf(p.id).length && g.spousesOf(p.id).every((s) => !g.parentsOf(s).length),
  );
  candidates.sort((a, b) => desc(b.id) - desc(a.id) || (a.gender === 'male' ? -1 : 1));
  return candidates[0];
}

function depthBelow(g, id, seen = new Set()) {
  if (seen.has(id)) return 0;
  seen.add(id);
  const kids = g.childrenOf(id);
  return 1 + (kids.length ? Math.max(...kids.map((k) => depthBelow(g, k, seen))) : 0);
}

/* ---------- Ghi dữ liệu ---------- */
const ins = db.prepare(`
  INSERT INTO persons (full_name, gender, birth_year, is_deceased, death_year, death_lunar_day, death_lunar_month,
                       alias_name, hometown, occupation, notes, burial_place, sibling_order)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insPC = db.prepare('INSERT OR IGNORE INTO parent_child (parent_id, child_id) VALUES (?, ?)');
const insM = db.prepare('INSERT OR IGNORE INTO marriages (person1_id, person2_id, ordinal, note) VALUES (?, ?, ?, ?)');

let created = 0;
function addPerson({ name, gender, birth, alive = false, alias = null, hometown = null, job = null, notes = null, order = null }) {
  const dead = !alive;
  const death = dead ? Math.min(birth + ri(45, 85), 2024) : null;
  const id = Number(
    ins.run(
      name,
      gender,
      birth,
      dead ? 1 : 0,
      death,
      dead ? ri(1, 29) : null,
      dead ? ri(1, 12) : null,
      alias,
      hometown,
      job,
      notes,
      dead && rnd() < 0.6 ? pick(PLACES) : null,
      order,
    ).lastInsertRowid,
  );
  created++;
  return id;
}
const marry = (a, b, ordinal = null, note = null) => insM.run(Math.min(a, b), Math.max(a, b), ordinal, note);
const maleName = () => `${CLAN} ${pick(MALE)}`;
const femaleBlood = () => `Nguyễn Thị ${pick(FEMALE)}`;
const outsider = (gender) => (gender === 'female' ? `${pick(SURNAMES)} Thị ${pick(FEMALE)}` : `${pick(SURNAMES)} Văn ${pick(MALE)}`);

/** Thêm vài anh chị em cho `childId` (con của cha f, mẹ m); một số anh em trai có vợ con (nhánh phụ). */
function addSiblings(f, m, childBirth, count) {
  for (let i = 0; i < count; i++) {
    const male = rnd() < 0.55;
    const birth = childBirth + ri(-7, 9);
    const alive = birth > 1945;
    const sib = addPerson({ name: male ? maleName() : femaleBlood(), gender: male ? 'male' : 'female', birth, alive });
    insPC.run(f, sib);
    if (m) insPC.run(m, sib);
    if (male && rnd() < 0.45) {
      const wife = addPerson({ name: outsider('female'), gender: 'female', birth: birth + ri(1, 5), alive: birth + 3 > 1945 });
      marry(sib, wife);
      const kids = ri(1, 2);
      for (let k = 0; k < kids; k++) {
        const kMale = rnd() < 0.6;
        const kb = birth + ri(22, 34);
        const kid = addPerson({ name: kMale ? maleName() : femaleBlood(), gender: kMale ? 'male' : 'female', birth: kb, alive: kb > 1945 });
        insPC.run(sib, kid);
        insPC.run(wife, kid);
      }
    }
  }
}

/* ---------- Chạy ---------- */
let g = loadGraph();
const root = findRoot(g);
if (!root) {
  console.log('[seed:generations] Chưa có dữ liệu — hãy chạy "npm run seed" trước.');
  process.exit(0);
}
const have = depthBelow(g, root.id);
const need = TARGET - have;

transaction(() => {
  if (need > 0) {
    let child = root.id;
    let childBirth = root.birth_year ?? 1920;
    for (let step = 1; step <= need; step++) {
      const isTop = step === need;
      const fBirth = childBirth - ri(24, 33);
      const father = addPerson({
        name: maleName(),
        gender: 'male',
        birth: fBirth,
        alias: isTop ? 'Cụ Thủy tổ' : rnd() < 0.35 ? pick(ALIAS) : null,
        hometown: isTop ? 'Thanh Hoá' : 'Nam Định',
        job: rnd() < 0.6 ? pick(JOBS) : null,
        notes: isTop
          ? 'Thủy tổ dòng họ Nguyễn Công. Theo gia phả chép tay, cụ từ Thanh Hoá ra làng Hành Thiện (Nam Định) khai hoang lập nghiệp vào khoảng cuối thế kỷ XV.'
          : null,
        order: 1,
      });
      const mother = addPerson({ name: outsider('female'), gender: 'female', birth: fBirth + ri(1, 6) });

      if (step === Math.min(8, need - 1)) {
        // Một ông hai bà: vợ cả sinh con gái, vợ hai (vợ lẽ) là mẹ của dòng trưởng
        const first = addPerson({ name: outsider('female'), gender: 'female', birth: fBirth + ri(0, 3) });
        marry(father, first, 1, null);
        marry(father, mother, 2, 'Vợ lẽ');
        const daughter = addPerson({ name: femaleBlood(), gender: 'female', birth: childBirth - ri(2, 5) });
        insPC.run(father, daughter);
        insPC.run(first, daughter);
      } else {
        marry(father, mother);
      }

      insPC.run(father, child);
      insPC.run(mother, child);
      addSiblings(father, mother, childBirth, ri(0, 3));

      child = father;
      childBirth = fBirth;
    }
  }

  // ---- Người cùng huyết thống (con cháu của thủy tổ) ----
  g = loadGraph();
  const top = findRoot(g);
  const blood = new Set();
  const walk = (id) => {
    if (blood.has(id)) return;
    blood.add(id);
    g.childrenOf(id).forEach(walk);
  };
  walk(top.id);

  // ---- Mỗi cặp vợ chồng có ít nhất 1–2 con (chỉ thêm cho cặp chưa có con chung) ----
  let filledCouples = 0;
  for (const m of db.prepare('SELECT person1_id, person2_id FROM marriages').all()) {
    const a = g.persons.get(m.person1_id);
    const b = g.persons.get(m.person2_id);
    if (!a || !b) continue;
    const common = g.childrenOf(a.id).filter((c) => g.childrenOf(b.id).includes(c));
    if (common.length) continue;
    const husband = a.gender === 'male' ? a : b.gender === 'male' ? b : a;
    const wife = husband === a ? b : a;
    // Con của người con trai trong họ -> họ Nguyễn Công / Nguyễn Thị; con của con gái đi lấy chồng -> họ của chồng
    const clanFather = blood.has(husband.id);
    const fatherSurname = husband.full_name.trim().split(/\s+/)[0];
    const base = Math.max(husband.birth_year ?? 1950, (wife.birth_year ?? 1950) - 2);
    const n = ri(1, 2);
    let kb = base + ri(22, 32);
    let added = 0;
    for (let k = 0; k < n; k++) {
      if (kb > 2022) break; // cặp còn quá trẻ -> không bịa thêm con
      const male = rnd() < 0.55;
      const name = male
        ? clanFather ? maleName() : `${fatherSurname} Văn ${pick(MALE)}`
        : clanFather ? femaleBlood() : `${fatherSurname} Thị ${pick(FEMALE)}`;
      const kid = addPerson({ name, gender: male ? 'male' : 'female', birth: kb, alive: kb > 1945 });
      insPC.run(husband.id, kid);
      insPC.run(wife.id, kid);
      if (clanFather) blood.add(kid);
      added++;
      kb += ri(2, 6);
    }
    if (added) filledCouples++;
  }
  g = loadGraph();

  // ---- (Tuỳ chọn) --add-children: mỗi cặp vợ chồng thêm ngẫu nhiên 1–2 con ----
  let extraKids = 0;
  if (process.argv.includes('--add-children')) {
    for (const m of db.prepare('SELECT person1_id, person2_id FROM marriages').all()) {
      const a = g.persons.get(m.person1_id);
      const b = g.persons.get(m.person2_id);
      if (!a || !b) continue;
      const husband = a.gender === 'male' ? a : b.gender === 'male' ? b : a;
      const wife = husband === a ? b : a;
      const clanFather = blood.has(husband.id);
      const fatherSurname = husband.full_name.trim().split(/\s+/)[0];
      const momBirth = wife.birth_year ?? (husband.birth_year ?? 1950) + 3;
      // Năm sinh con trong khoảng mẹ 19–42 tuổi, không quá 2023
      const from = momBirth + 19;
      const to = Math.min(momBirth + 42, 2023);
      if (from > to) continue;
      const n = ri(1, 2);
      for (let k = 0; k < n; k++) {
        const kb = ri(from, to);
        const male = rnd() < 0.5;
        const name = male
          ? clanFather ? maleName() : `${fatherSurname} Văn ${pick(MALE)}`
          : clanFather ? femaleBlood() : `${fatherSurname} Thị ${pick(FEMALE)}`;
        const kid = addPerson({ name, gender: male ? 'male' : 'female', birth: kb, alive: kb > 1945 });
        insPC.run(husband.id, kid);
        insPC.run(wife.id, kid);
        if (clanFather) blood.add(kid);
        extraKids++;
      }
    }
    console.log(`[seed:generations] --add-children: thêm ${extraKids} người con ngẫu nhiên.`);
    g = loadGraph();
  }

  // ---- (Tuỳ chọn) --unknown-years: một số cụ đời xa (sinh trước 1700) không rõ năm sinh / năm mất ----
  if (process.argv.includes('--unknown-years')) {
    let noBirth = 0;
    let noDeath = 0;
    const setBirth = db.prepare('UPDATE persons SET birth_year = NULL, birth_month = NULL, birth_day = NULL WHERE id = ?');
    const setDeath = db.prepare('UPDATE persons SET death_year = NULL, death_month = NULL, death_day = NULL WHERE id = ?');
    for (const p of g.persons.values()) {
      if (p.birth_year == null || p.birth_year >= 1700) continue;
      const r = rnd();
      if (r < 0.15) {
        // không rõ cả hai
        setBirth.run(p.id);
        setDeath.run(p.id);
        noBirth++;
        noDeath++;
      } else if (r < 0.35) {
        setBirth.run(p.id);
        noBirth++;
      } else if (r < 0.55) {
        setDeath.run(p.id);
        noDeath++;
      }
    }
    console.log(`[seed:generations] --unknown-years: ${noBirth} người không rõ năm sinh, ${noDeath} người không rõ năm mất.`);
    g = loadGraph();
  }

  // ---- Đổi tên nam giới cùng huyết thống thành "Nguyễn Công <tên>" ----
  const renames = [];
  const upd = db.prepare(`UPDATE persons SET full_name = ?, updated_at = datetime('now') WHERE id = ?`);
  for (const id of blood) {
    const p = g.persons.get(id);
    if (p.gender !== 'male' || p.full_name.startsWith(`${CLAN} `)) continue;
    const given = p.full_name.trim().split(/\s+/).pop();
    const name = `${CLAN} ${given}`;
    upd.run(name, id);
    renames.push([p.full_name, name]);
  }
  // Cập nhật tên cũ xuất hiện trong bảng tin & sổ quỹ
  for (const [oldName, newName] of renames) {
    db.prepare('UPDATE posts SET title = replace(title, ?, ?), content = replace(content, ?, ?)').run(oldName, newName, oldName, newName);
    db.prepare('UPDATE fund_transactions SET party = replace(party, ?, ?), description = replace(description, ?, ?)').run(
      oldName,
      newName,
      oldName,
      newName,
    );
  }

  logAudit({
    user: null,
    action: 'import',
    entityType: 'backup',
    summary: `Dữ liệu mẫu: thêm ${created} người (${Math.max(need, 0)} đời tổ tiên, con cho ${filledCouples} cặp vợ chồng), đổi ${renames.length} tên nam giới sang họ ${CLAN}`,
  });
  console.log(`[seed:generations] Thêm con cho ${filledCouples} cặp vợ chồng chưa có con.`);
  console.log(`[seed:generations] Có ${have} đời, thêm ${Math.max(need, 0)} đời tổ tiên (${created} người).`);
  console.log(`[seed:generations] Đổi tên ${renames.length} người: ${renames.map(([a, b]) => `${a} → ${b}`).join('; ')}`);
});

g = loadGraph();
console.log(`[seed:generations] Hiện có ${g.persons.size} người, ${depthBelow(g, findRoot(g).id)} đời.`);
