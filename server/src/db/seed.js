/**
 * Tạo dữ liệu mẫu để thử nghiệm.
 *   npm run seed         -> KHÔNG ghi đè: chỉ thêm phần còn trống
 *                           (thành viên nếu chưa có ai; sự kiện / bảng tin / sổ quỹ nếu bảng đó trống;
 *                            bổ sung ngày giỗ, tên húy... cho các thành viên mẫu nếu đang để trống)
 *   npm run seed:force   -> XOÁ toàn bộ thành viên, sự kiện, bài viết, sổ quỹ rồi tạo lại
 */
import { db, transaction } from './local-sync.js';

const force = process.argv.includes('--force');
const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

// [key, họ tên, giới tính, ngày, tháng, năm sinh, đã mất, năm mất, thứ tự, ghi chú]
const people = [
  ['cu_ong', 'Nguyễn Công Phúc', 'male', 12, 3, 1920, true, 1995, 1, 'Cụ tổ đời thứ nhất, quê Nam Định. Có công dựng nhà thờ họ.'],
  ['cu_ba', 'Trần Thị Lộc', 'female', null, null, 1924, true, 2001, null, null],

  ['ong_ca', 'Nguyễn Công An', 'male', 5, 7, 1945, true, 2015, 1, 'Trưởng họ.'],
  ['ba_ca', 'Lê Thị Bình', 'female', 20, 10, 1948, false, null, null, null],
  ['ong_hai', 'Nguyễn Công Bảo', 'male', null, 2, 1950, false, null, 2, null],
  ['ba_hai', 'Phạm Thị Cúc', 'female', null, null, 1953, false, null, null, null],
  ['co_ba', 'Nguyễn Thị Dung', 'female', 1, 1, 1955, false, null, 3, 'Lấy chồng xa, sống tại TP.HCM.'],

  ['chu_1', 'Nguyễn Công Cường', 'male', 15, 8, 1970, false, null, 1, null],
  ['thim_1', 'Hoàng Thị Hoa', 'female', 3, 4, 1972, false, null, null, null],
  ['co_2', 'Nguyễn Thị Hằng', 'female', null, null, 1974, false, null, 2, null],
  ['chu_3', 'Nguyễn Công Đức', 'male', 9, 9, 1976, false, null, 1, null],
  ['thim_3', 'Vũ Thị Mai', 'female', null, 6, 1979, false, null, null, null],
  ['chu_4', 'Nguyễn Công Hùng', 'male', null, null, 1980, false, null, 2, null],

  ['chau_1', 'Nguyễn Công Khang', 'male', 22, 12, 1998, false, null, 1, null],
  ['chau_2', 'Nguyễn Ngọc Lan', 'female', 14, 2, 2001, false, null, 2, null],
  ['chau_3', 'Nguyễn Công Huy', 'male', 30, 5, 2005, false, null, 1, null],
];

// Thông tin bổ sung (tính năng mở rộng) cho các thành viên mẫu
const extras = {
  'Nguyễn Công Phúc': { alias_name: 'Cụ Cả', han_nom_name: '阮文福', death_lunar_day: 8, death_lunar_month: 2, memorial_host: 'Chi trưởng', burial_place: 'Nghĩa trang làng Hành Thiện, Nam Định', burial_lat: 20.2667, burial_lng: 106.2333, hometown: 'Nam Định', occupation: 'Nhà nho, thầy đồ' },
  'Trần Thị Lộc': { death_lunar_day: 17, death_lunar_month: 11, memorial_host: 'Chi trưởng', burial_place: 'Nghĩa trang làng Hành Thiện, Nam Định' },
  'Nguyễn Công An': { alias_name: 'Ông Cả An', death_day: 2, death_month: 9, memorial_host: 'Anh Nguyễn Công Cường' },
  'Nguyễn Công Cường': { occupation: 'Kỹ sư xây dựng', hometown: 'Hà Nội' },
  'Nguyễn Công Khang': { occupation: 'Sinh viên Đại học Bách khoa' },
};

const marriages = [
  ['cu_ong', 'cu_ba'],
  ['ong_ca', 'ba_ca'],
  ['ong_hai', 'ba_hai'],
  ['chu_1', 'thim_1'],
  ['chu_3', 'thim_3'],
];

const children = {
  cu_ong: ['ong_ca', 'ong_hai', 'co_ba'],
  cu_ba: ['ong_ca', 'ong_hai', 'co_ba'],
  ong_ca: ['chu_1', 'co_2'],
  ba_ca: ['chu_1', 'co_2'],
  ong_hai: ['chu_3', 'chu_4'],
  ba_hai: ['chu_3', 'chu_4'],
  chu_1: ['chau_1', 'chau_2'],
  thim_1: ['chau_1', 'chau_2'],
  chu_3: ['chau_3'],
  thim_3: ['chau_3'],
};

const events = [
  ['Giỗ tổ dòng họ', 'gio_to', 'lunar', 10, 3, 'Nhà thờ họ, Nam Định', 'Chi trưởng (năm chẵn) / Chi thứ (năm lẻ)', 'Con cháu các chi về dâng hương, họp họ đầu năm.'],
  ['Tảo mộ cuối năm', 'tao_mo', 'lunar', 23, 12, 'Nghĩa trang làng', 'Các chi tự sắp xếp', 'Sửa sang, dọn dẹp mộ phần trước Tết.'],
  ['Họp họ thường niên', 'hop_ho', 'solar', 1, 5, 'Nhà thờ họ', 'Ban liên lạc dòng họ', null],
];

const posts = [
  ['news', 'Thông báo giỗ tổ năm nay', 'Kính mời con cháu các chi về dự giỗ tổ ngày 10 tháng 3 âm lịch tại nhà thờ họ.\nMỗi gia đình cử ít nhất một người tham dự.', 1],
  ['rule', 'Tộc ước dòng họ', '1. Con cháu trong họ thương yêu, đùm bọc lẫn nhau.\n2. Hằng năm về dự giỗ tổ, đóng góp quỹ họ theo khả năng.\n3. Khi có việc hiếu, hỷ phải báo cho trưởng họ.\n4. Giữ gìn gia phong, không làm điều trái pháp luật.', 0],
  ['teaching', 'Lời dạy của cụ tổ', 'Uống nước nhớ nguồn. Lấy chữ Hiếu làm đầu, chữ Nhẫn làm trọng, chữ Cần làm gốc.', 0],
  ['honor', 'Nguyễn Công Khang đỗ thủ khoa đầu vào', 'Cháu Khang (đời thứ 4) đỗ thủ khoa đầu vào Đại học Bách khoa Hà Nội. Dòng họ khen thưởng 2.000.000đ.', 0],
];

const fund = [
  ['income', 5000000, '2026-01-20', 'Ông Nguyễn Công Cường', 'Công đức xây tường bao nhà thờ họ'],
  ['income', 2000000, '2026-02-05', 'Gia đình chi thứ hai', 'Đóng góp quỹ họ năm 2026'],
  ['expense', 1500000, '2026-04-07', 'Ban lễ tân', 'Mua lễ vật giỗ tổ'],
  ['expense', 2000000, '2026-08-20', 'Nguyễn Công Khang', 'Khen thưởng thủ khoa'],
];

transaction(() => {
  if (force) {
    db.exec(`DELETE FROM parent_child; DELETE FROM marriages; DELETE FROM persons; DELETE FROM events;
             DELETE FROM posts; DELETE FROM fund_transactions;
             DELETE FROM sqlite_sequence WHERE name IN ('persons','events','posts','fund_transactions');`);
  }

  // ---- Thành viên ----
  if (count('persons') === 0) {
    const insert = db.prepare(`
      INSERT INTO persons (full_name, gender, birth_day, birth_month, birth_year, is_deceased, death_year, sibling_order, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const idOf = {};
    for (const [key, name, gender, d, m, y, dead, deathYear, order, notes] of people) {
      idOf[key] = Number(insert.run(name, gender, d, m, y, dead ? 1 : 0, deathYear, order, notes).lastInsertRowid);
    }
    const insMarriage = db.prepare('INSERT INTO marriages (person1_id, person2_id) VALUES (?, ?)');
    for (const [a, b] of marriages) insMarriage.run(Math.min(idOf[a], idOf[b]), Math.max(idOf[a], idOf[b]));
    const insPC = db.prepare('INSERT INTO parent_child (parent_id, child_id) VALUES (?, ?)');
    for (const [parent, kids] of Object.entries(children)) for (const kid of kids) insPC.run(idOf[parent], idOf[kid]);
    console.log(`[seed] Đã tạo ${people.length} thành viên mẫu.`);
  } else {
    console.log('[seed] Đã có thành viên — không tạo lại.');
  }

  // ---- Bổ sung thông tin cho thành viên mẫu (chỉ điền vào trường đang trống) ----
  let enriched = 0;
  for (const [name, fields] of Object.entries(extras)) {
    const row = db.prepare('SELECT * FROM persons WHERE full_name = ?').get(name);
    if (!row) continue;
    for (const [col, val] of Object.entries(fields)) {
      if (row[col] == null) {
        db.prepare(`UPDATE persons SET ${col} = ? WHERE id = ?`).run(val, row.id);
        enriched++;
      }
    }
  }
  if (enriched) console.log(`[seed] Đã bổ sung ${enriched} trường thông tin cho thành viên mẫu.`);

  // ---- Sự kiện / bảng tin / sổ quỹ ----
  if (count('events') === 0) {
    const ins = db.prepare('INSERT INTO events (title, event_type, calendar, day, month, location, assignee, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const e of events) ins.run(...e);
    console.log(`[seed] Đã tạo ${events.length} sự kiện mẫu.`);
  }
  if (count('posts') === 0) {
    const ins = db.prepare('INSERT INTO posts (category, title, content, pinned, person_id) VALUES (?, ?, ?, ?, ?)');
    for (const [cat, title, content, pinned] of posts) {
      const pid = cat === 'honor' ? db.prepare("SELECT id FROM persons WHERE full_name = 'Nguyễn Công Khang'").get()?.id ?? null : null;
      ins.run(cat, title, content, pinned, pid);
    }
    console.log(`[seed] Đã tạo ${posts.length} bài viết mẫu.`);
  }
  if (count('fund_transactions') === 0) {
    const ins = db.prepare('INSERT INTO fund_transactions (type, amount, date, party, description) VALUES (?, ?, ?, ?, ?)');
    for (const f of fund) ins.run(...f);
    console.log(`[seed] Đã tạo ${fund.length} khoản thu/chi mẫu.`);
  }
});
