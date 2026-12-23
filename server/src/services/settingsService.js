import { db } from '../db/index.js';
import { parseEnum, parseText, throwIfErrors, toBool } from '../utils/validate.js';
import { logAudit } from './auditService.js';

/** Giá trị mặc định của các cài đặt. Thêm cài đặt mới: thêm vào đây + parseSettingsInput. */
const DEFAULTS = {
  clanName: 'Dòng họ Nguyễn Công',
  origin: '',
  intro: '',
  visibility: 'public', // 'public' | 'private'
  hideLivingDetails: true, // che ngày/tháng sinh, ghi chú của người còn sống với khách chưa đăng nhập
};

const stmt = {
  all: db.prepare('SELECT key, value FROM settings'),
  upsert: db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
};

export function getSettings() {
  const result = { ...DEFAULTS };
  for (const { key, value } of stmt.all.all()) {
    if (!(key in DEFAULTS)) continue;
    result[key] = typeof DEFAULTS[key] === 'boolean' ? value === '1' : value;
  }
  return result;
}

export function parseSettingsInput(body = {}) {
  const errors = {};
  const out = {};
  if ('clanName' in body) out.clanName = parseText(body.clanName, 'clanName', 'Tên dòng họ', 200, errors) || DEFAULTS.clanName;
  if ('origin' in body) out.origin = parseText(body.origin, 'origin', 'Nguyên quán', 300, errors) || '';
  if ('intro' in body) out.intro = parseText(body.intro, 'intro', 'Lời giới thiệu', 10000, errors) || '';
  if ('visibility' in body) out.visibility = parseEnum(body.visibility, 'visibility', 'Chế độ hiển thị', ['public', 'private'], errors, 'public');
  if ('hideLivingDetails' in body) out.hideLivingDetails = toBool(body.hideLivingDetails);
  throwIfErrors(errors);
  return out;
}

export function updateSettings(values, user) {
  const before = getSettings();
  for (const [k, v] of Object.entries(values)) {
    stmt.upsert.run(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  }
  const after = getSettings();
  logAudit({ user, action: 'update', entityType: 'settings', summary: 'Cập nhật cài đặt chung', before, after });
  return after;
}
