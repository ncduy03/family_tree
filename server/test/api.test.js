// Kiểm thử API end-to-end trên DB tạm. Chạy: npm test (trong thư mục server/)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-tree-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');
process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'secret';
process.env.JWT_SECRET = 'test-secret';

const { createApp } = await import('../src/app.js');
const { close: closeDb } = await import('../src/db/index.js');

let server;
let base;
const tokens = {};

async function call(method, url, body, as = 'admin', extraHeaders = {}) {
  const isRaw = Buffer.isBuffer(body);
  const res = await fetch(base + url, {
    method,
    headers: {
      ...(isRaw ? {} : { 'Content-Type': 'application/json' }),
      ...(as && tokens[as] ? { Authorization: `Bearer ${tokens[as]}` } : {}),
      ...extraHeaders,
    },
    body: isRaw ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => {
  server.close();
  closeDb();
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    // Windows có thể chưa nhả khoá file SQLite ngay — thư mục tạm sẽ được hệ điều hành dọn sau
  }
});

test('đăng nhập sai / đúng (tài khoản admin tạo từ .env)', async () => {
  assert.equal((await call('POST', '/auth/login', { username: 'admin', password: 'x' }, null)).status, 401);
  const ok = await call('POST', '/auth/login', { username: 'admin', password: 'secret' }, null);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, 'admin');
  tokens.admin = ok.body.token;
});

test('chưa đăng nhập thì không được tạo', async () => {
  assert.equal((await call('POST', '/persons', { fullName: 'A' }, null)).status, 401);
});

let father, mother, child;

test('CRUD + quan hệ + kiểm tra hợp lệ', async () => {
  const empty = await call('POST', '/persons', { fullName: '   ' });
  assert.equal(empty.status, 400);
  assert.ok(empty.body.details.fullName);

  assert.equal((await call('POST', '/persons', { fullName: 'X', birthDay: 30, birthMonth: 2 })).status, 400);
  assert.equal((await call('POST', '/persons', { fullName: 'X', isDeceased: true, deathLunarDay: 5 })).status, 400);

  father = (
    await call('POST', '/persons', {
      fullName: 'Nguyễn Văn Cha',
      gender: 'male',
      birthYear: 1950,
      aliasName: 'Cả Tý',
      isDeceased: true,
      deathYear: 2010,
      deathLunarDay: 12,
      deathLunarMonth: 3,
      burialLat: 21.03,
      burialLng: 105.85,
      phone: '0900000000',
    })
  ).body.data;
  assert.equal(father.deathLunarDay, 12);
  assert.equal(father.aliasName, 'Cả Tý');

  mother = (await call('POST', '/persons', { fullName: 'Lê Thị Mẹ', gender: 'female', birthDay: 2, birthMonth: 3, birthYear: 1955, spouseIds: [father.id] })).body.data;
  child = (await call('POST', '/persons', { fullName: 'Nguyễn Văn Con', parentIds: [father.id, mother.id] })).body.data;
  assert.equal(child.parents.length, 2);

  const fd = (await call('GET', `/persons/${father.id}`)).body.data;
  assert.deepEqual(fd.children.map((c) => c.id), [child.id]);

  assert.equal((await call('PUT', `/persons/${child.id}`, { fullName: 'Nguyễn Văn Con', childIds: [father.id] })).status, 400);
  const third = (await call('POST', '/persons', { fullName: 'Người thứ ba' })).body.data;
  assert.equal((await call('PUT', `/persons/${third.id}`, { fullName: 'Người thứ ba', childIds: [child.id] })).status, 400);

  const upd = await call('PUT', `/persons/${child.id}`, { fullName: 'Nguyễn Văn Con Út', birthYear: 1980 });
  assert.equal(upd.body.data.parents.length, 2);

  // tìm kiếm không dấu, cả tên thường gọi
  assert.equal((await call('GET', '/persons?q=nguyen van con')).body.data.length, 1);
  assert.equal((await call('GET', '/persons?q=ca ty')).body.data.length, 1);
});

test('một ông nhiều bà: thứ tự hôn nhân & ghi chú', async () => {
  const h = (await call('POST', '/persons', { fullName: 'Ông Đa Thê', gender: 'male' })).body.data;
  const w1 = (await call('POST', '/persons', { fullName: 'Bà Cả', gender: 'female' })).body.data;
  const w2 = (await call('POST', '/persons', { fullName: 'Bà Hai', gender: 'female' })).body.data;
  // thứ tự trong spouseIds = thứ tự hôn nhân: w1 là vợ cả, w2 là vợ hai
  const upd = await call('PUT', `/persons/${h.id}`, {
    fullName: 'Ông Đa Thê',
    gender: 'male',
    spouseIds: [w1.id, w2.id],
    spouseNotes: { [w2.id]: 'Tục huyền' },
  });
  assert.equal(upd.status, 200);
  assert.deepEqual(upd.body.data.spouses.map((s) => [s.id, s.marriageOrdinal, s.marriageNote]), [
    [w1.id, 1, null],
    [w2.id, 2, 'Tục huyền'],
  ]);
  // Sửa từ phía bà hai (chỉ có 1 chồng) -> KHÔNG được ghi đè thứ tự thành 1
  await call('PUT', `/persons/${w2.id}`, { fullName: 'Bà Hai', gender: 'female', spouseIds: [h.id] });
  const again = (await call('GET', `/persons/${h.id}`)).body.data;
  assert.deepEqual(again.spouses.map((s) => [s.id, s.marriageOrdinal, s.marriageNote]), [
    [w1.id, 1, null],
    [w2.id, 2, 'Tục huyền'],
  ]);
  // Đổi thứ tự
  const swapped = (await call('PUT', `/persons/${h.id}`, { fullName: 'Ông Đa Thê', gender: 'male', spouseIds: [w2.id, w1.id] })).body.data;
  assert.deepEqual(swapped.spouses.map((s) => [s.id, s.marriageOrdinal]), [
    [w2.id, 1],
    [w1.id, 2],
  ]);
  const tree = (await call('GET', '/tree')).body.data;
  assert.equal(tree.marriages.find((m) => m.person1Id === Math.min(h.id, w2.id) && m.person2Id === Math.max(h.id, w2.id)).note, 'Tục huyền');
  for (const p of [h, w1, w2]) await call('DELETE', `/persons/${p.id}`);
});

test('quyền riêng tư: khách không thấy liên hệ & chi tiết người còn sống', async () => {
  const tree = (await call('GET', '/tree', null, null)).body.data;
  const f = tree.persons.find((p) => p.id === father.id);
  const m = tree.persons.find((p) => p.id === mother.id);
  assert.equal(f.phone, null);
  assert.equal(m.birthDay, null); // còn sống -> ẩn ngày sinh
  assert.equal(m.birthYear, 1955);
  const asAdmin = (await call('GET', `/persons/${father.id}`)).body.data;
  assert.equal(asAdmin.phone, '0900000000');

  // Chế độ riêng tư
  assert.equal((await call('PUT', '/admin/settings', { visibility: 'private', clanName: 'Họ Test' })).status, 200);
  const blocked = await call('GET', '/tree', null, null);
  assert.equal(blocked.status, 401);
  assert.equal(blocked.body.code, 'PRIVATE');
  assert.equal((await call('GET', '/settings', null, null)).body.data.clanName, 'Họ Test');
  await call('PUT', '/admin/settings', { visibility: 'public' });
});

test('tài khoản & phân quyền, đề xuất & duyệt', async () => {
  const u = await call('POST', '/admin/users', { username: 'member1', password: '123456', role: 'member', personId: child.id });
  assert.equal(u.status, 201);
  await call('POST', '/admin/users', { username: 'editor1', password: '123456', role: 'editor' });
  tokens.member = (await call('POST', '/auth/login', { username: 'member1', password: '123456' }, null)).body.token;
  tokens.editor = (await call('POST', '/auth/login', { username: 'editor1', password: '123456' }, null)).body.token;

  // member không sửa trực tiếp được, không vào được admin
  assert.equal((await call('POST', '/persons', { fullName: 'M' }, 'member')).status, 403);
  assert.equal((await call('GET', '/admin/users', null, 'member')).status, 403);
  // editor sửa trực tiếp được nhưng không quản lý tài khoản
  assert.equal((await call('POST', '/persons', { fullName: 'Editor thêm' }, 'editor')).status, 201);
  assert.equal((await call('GET', '/admin/users', null, 'editor')).status, 403);

  // member gửi đề xuất thêm con cho child
  const pr = await call('POST', '/proposals', { action: 'create', data: { fullName: 'Cháu Đề Xuất', parentIds: [child.id] }, note: 'con em' }, 'member');
  assert.equal(pr.status, 201);
  const badPr = await call('POST', '/proposals', { action: 'create', data: { fullName: '' } }, 'member');
  assert.equal(badPr.status, 400);

  const mine = (await call('GET', '/proposals', null, 'member')).body.data;
  assert.equal(mine.length, 1);
  assert.equal((await call('POST', `/proposals/${pr.body.data.id}/approve`, {}, 'member')).status, 403);

  const ap = await call('POST', `/proposals/${pr.body.data.id}/approve`, {});
  assert.equal(ap.status, 200);
  assert.equal(ap.body.data.proposal.status, 'approved');
  assert.deepEqual(ap.body.data.person.parents.map((p) => p.id), [child.id]);
  assert.equal((await call('POST', `/proposals/${pr.body.data.id}/approve`, {})).status, 400);

  // đổi mật khẩu
  assert.equal((await call('POST', '/auth/password', { currentPassword: 'sai', newPassword: 'abcdef' }, 'member')).status, 400);
  assert.equal((await call('POST', '/auth/password', { currentPassword: '123456', newPassword: 'abcdef' }, 'member')).status, 200);
});

test('nhật ký & khôi phục người đã xoá (kèm quan hệ)', async () => {
  assert.equal((await call('DELETE', `/persons/${father.id}`)).status, 204);
  assert.equal((await call('GET', `/persons/${father.id}`)).status, 404);

  const logs = (await call('GET', `/admin/audit?entityType=person&entityId=${father.id}`)).body.data.items;
  const del = logs.find((l) => l.action === 'delete');
  assert.ok(del);
  const r = await call('POST', `/admin/audit/${del.id}/restore`, {});
  assert.equal(r.status, 200);
  assert.equal(r.body.data.fullName, 'Nguyễn Văn Cha');
  assert.deepEqual(r.body.data.spouses.map((s) => s.id), [mother.id]);
  assert.deepEqual(r.body.data.children.map((s) => s.id), [child.id]);
});

test('tư liệu: tải lên ảnh, đặt làm ảnh đại diện, xem file, xoá', async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6300010000000500010d0a2db40000000049454e44ae426082', 'hex');
  const up = await call('POST', `/media?personId=${child.id}&title=Chân dung&category=portrait&setAsAvatar=1`, png, 'editor', { 'Content-Type': 'image/png' });
  assert.equal(up.status, 201);
  assert.equal((await call('GET', `/persons/${child.id}`)).body.data.avatarMediaId, up.body.data.id);
  const file = await fetch(`${base}/media/${up.body.data.id}/file`);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'image/png');
  const bad = await call('POST', '/media', Buffer.from('hello'), 'editor', { 'Content-Type': 'text/html' });
  assert.notEqual(bad.status, 201);
  assert.equal((await call('POST', '/media', png, 'member', { 'Content-Type': 'image/png' })).status, 403);
  assert.equal((await call('DELETE', `/media/${up.body.data.id}`, null, 'editor')).status, 204);
  assert.equal((await call('GET', `/persons/${child.id}`)).body.data.avatarMediaId, null);
});

test('bảng tin, sổ quỹ, sự kiện', async () => {
  assert.equal((await call('POST', '/posts', { category: 'rule', title: 'Tộc ước', content: 'Điều 1' }, 'editor')).status, 201);
  assert.equal((await call('GET', '/posts?category=rule', null, null)).body.data.length, 1);

  assert.equal((await call('POST', '/fund', { type: 'income', amount: 500000, date: '2026-01-15', party: 'Ông A' }, 'editor')).status, 201);
  assert.equal((await call('POST', '/fund', { type: 'expense', amount: 200000, date: '2026-02-30' }, 'editor')).status, 400);
  await call('POST', '/fund', { type: 'expense', amount: 200000, date: '2026-02-01' }, 'editor');
  assert.equal((await call('GET', '/fund', null, null)).status, 401); // khách không xem được sổ quỹ
  const fund = (await call('GET', '/fund', null, 'member')).body.data;
  assert.equal(fund.totals.balance, 300000);

  assert.equal((await call('POST', '/events', { title: 'Giỗ tổ', eventType: 'gio_to', calendar: 'lunar', day: 10, month: 3 }, 'editor')).status, 201);
  assert.equal((await call('GET', '/events', null, null)).body.data.length, 1);
});

test('export / import (v2)', async () => {
  const exp = await call('GET', '/admin/export');
  assert.equal(exp.status, 200);
  assert.equal(exp.body.version, 2);
  const n = exp.body.persons.length;
  const imp = await call('POST', '/admin/import', exp.body);
  assert.equal(imp.status, 200);
  const tree = (await call('GET', '/tree')).body.data;
  assert.equal(tree.persons.length, n);
  assert.equal((await call('GET', '/posts')).body.data.length, 1);
  assert.equal((await call('GET', '/events')).body.data.length, 1);
});
