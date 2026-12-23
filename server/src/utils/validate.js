import { badRequest } from './httpError.js';

const GENDERS = ['male', 'female', 'other'];

export const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
export const toBool = (v) => v === true || v === 1 || v === '1' || v === 'true';

export function daysInMonth(month, year) {
  if (month === 2) {
    if (year == null) return 29; // chưa biết năm -> cho phép 29/2
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function parseIntField(value, field, label, min, max, errors) {
  if (isBlank(value)) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    errors[field] = `${label} phải là số nguyên từ ${min} đến ${max}`;
    return null;
  }
  return n;
}

export function parseNumberField(value, field, label, min, max, errors) {
  if (isBlank(value)) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    errors[field] = `${label} phải là số từ ${min} đến ${max}`;
    return null;
  }
  return n;
}

/** Chuỗi tuỳ chọn: trim, rỗng -> null, giới hạn độ dài. */
export function parseText(value, field, label, max, errors) {
  if (isBlank(value)) return null;
  const s = String(value).trim();
  if (s.length > max) errors[field] = `${label} tối đa ${max} ký tự`;
  return s;
}

/** Chuỗi bắt buộc. */
export function parseRequiredText(value, field, label, max, errors) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) errors[field] = `${label} là bắt buộc`;
  else if (s.length > max) errors[field] = `${label} tối đa ${max} ký tự`;
  return s;
}

export function parseEnum(value, field, label, allowed, errors, fallback = null) {
  if (isBlank(value)) return fallback;
  if (allowed.includes(value)) return value;
  errors[field] = `${label} không hợp lệ`;
  return fallback;
}

export function throwIfErrors(errors) {
  if (Object.keys(errors).length > 0) {
    throw badRequest('Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại', errors);
  }
}

function parseDateParts(body, prefix, labelPrefix, errors) {
  const day = parseIntField(body[`${prefix}Day`], `${prefix}Day`, `Ngày ${labelPrefix}`, 1, 31, errors);
  const month = parseIntField(body[`${prefix}Month`], `${prefix}Month`, `Tháng ${labelPrefix}`, 1, 12, errors);
  const year = parseIntField(body[`${prefix}Year`], `${prefix}Year`, `Năm ${labelPrefix}`, 1, 9999, errors);
  if (day != null && month != null && day > daysInMonth(month, year)) {
    errors[`${prefix}Day`] = `Tháng ${month}${year ? `/${year}` : ''} không có ngày ${day}`;
  }
  return { day, month, year };
}

function parseIdList(value, field, label, errors) {
  if (value === undefined) return undefined; // không gửi -> không thay đổi quan hệ
  if (value === null) return [];
  if (!Array.isArray(value)) {
    errors[field] = `${label} phải là một danh sách`;
    return undefined;
  }
  const ids = [];
  for (const v of value) {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) {
      errors[field] = `${label} chứa ID không hợp lệ`;
      return undefined;
    }
    if (!ids.includes(n)) ids.push(n);
  }
  return ids;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** { [spouseId]: "Tục huyền" } -> Map<number, string|null>. undefined = không thay đổi ghi chú. */
function parseSpouseNotes(value, errors) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) {
    errors.spouseNotes = 'Ghi chú hôn nhân không hợp lệ';
    return undefined;
  }
  const out = new Map();
  for (const [k, v] of Object.entries(value)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1) continue;
    const s = isBlank(v) ? null : String(v).trim();
    if (s && s.length > 100) {
      errors.spouseNotes = 'Ghi chú hôn nhân tối đa 100 ký tự';
      return undefined;
    }
    out.set(id, s);
  }
  return out;
}

/**
 * Kiểm tra & chuẩn hoá dữ liệu thành viên từ request body.
 * Chỉ `fullName` là bắt buộc. Trường rỗng -> null.
 * @returns {{ person: object, relations: { parentIds?: number[], spouseIds?: number[], childIds?: number[] } }}
 */
export function parsePersonInput(body) {
  if (!body || typeof body !== 'object') throw badRequest('Dữ liệu gửi lên không hợp lệ');
  const errors = {};

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim().replace(/\s+/g, ' ') : '';
  if (!fullName) errors.fullName = 'Họ và tên là bắt buộc';
  else if (fullName.length > 200) errors.fullName = 'Họ và tên tối đa 200 ký tự';

  const gender = parseEnum(body.gender, 'gender', 'Giới tính', GENDERS, errors);

  const birth = parseDateParts(body, 'birth', 'sinh', errors);
  const isDeceased = toBool(body.isDeceased);
  let death = { day: null, month: null, year: null };
  let deathLunarDay = null;
  let deathLunarMonth = null;
  let deathLunarLeap = false;
  let memorialHost = null;
  if (isDeceased) {
    death = parseDateParts(body, 'death', 'mất', errors);
    if (birth.year != null && death.year != null && death.year < birth.year) {
      errors.deathYear = 'Năm mất không được nhỏ hơn năm sinh';
    }
    deathLunarDay = parseIntField(body.deathLunarDay, 'deathLunarDay', 'Ngày giỗ (âm lịch)', 1, 30, errors);
    deathLunarMonth = parseIntField(body.deathLunarMonth, 'deathLunarMonth', 'Tháng giỗ (âm lịch)', 1, 12, errors);
    if ((deathLunarDay == null) !== (deathLunarMonth == null) && !errors.deathLunarDay && !errors.deathLunarMonth) {
      errors.deathLunarDay = 'Cần nhập cả ngày và tháng giỗ âm lịch';
    }
    deathLunarLeap = deathLunarMonth != null && toBool(body.deathLunarLeap);
    memorialHost = parseText(body.memorialHost, 'memorialHost', 'Người lo giỗ', 200, errors);
  }

  const siblingOrder = parseIntField(body.siblingOrder, 'siblingOrder', 'Thứ tự trong gia đình', 1, 100, errors);
  const notes = parseText(body.notes, 'notes', 'Tiểu sử / ghi chú', 10000, errors);

  const email = parseText(body.email, 'email', 'Email', 200, errors);
  if (email && !EMAIL_RE.test(email)) errors.email = 'Email không hợp lệ';

  const burialLat = parseNumberField(body.burialLat, 'burialLat', 'Vĩ độ', -90, 90, errors);
  const burialLng = parseNumberField(body.burialLng, 'burialLng', 'Kinh độ', -180, 180, errors);
  if ((burialLat == null) !== (burialLng == null) && !errors.burialLat && !errors.burialLng) {
    errors.burialLat = 'Cần nhập cả vĩ độ và kinh độ';
  }

  const relations = {
    parentIds: parseIdList(body.parentIds, 'parentIds', 'Cha/Mẹ', errors),
    // Thứ tự trong spouseIds = thứ tự hôn nhân (vợ cả, vợ hai...) khi có từ 2 vợ/chồng trở lên
    spouseIds: parseIdList(body.spouseIds, 'spouseIds', 'Vợ/Chồng', errors),
    childIds: parseIdList(body.childIds, 'childIds', 'Con', errors),
    spouseNotes: parseSpouseNotes(body.spouseNotes, errors),
  };
  if (relations.parentIds && relations.parentIds.length > 2) {
    errors.parentIds = 'Mỗi người chỉ có tối đa 2 cha/mẹ';
  }

  const person = {
    fullName,
    gender,
    aliasName: parseText(body.aliasName, 'aliasName', 'Tên húy / thường gọi', 200, errors),
    courtesyName: parseText(body.courtesyName, 'courtesyName', 'Tên tự', 200, errors),
    posthumousName: parseText(body.posthumousName, 'posthumousName', 'Thụy hiệu', 200, errors),
    hanNomName: parseText(body.hanNomName, 'hanNomName', 'Tên chữ Hán Nôm', 200, errors),
    birthDay: birth.day,
    birthMonth: birth.month,
    birthYear: birth.year,
    isDeceased,
    deathDay: death.day,
    deathMonth: death.month,
    deathYear: death.year,
    deathLunarDay,
    deathLunarMonth,
    deathLunarLeap,
    memorialHost,
    siblingOrder,
    hometown: parseText(body.hometown, 'hometown', 'Quê quán', 300, errors),
    occupation: parseText(body.occupation, 'occupation', 'Nghề nghiệp', 300, errors),
    phone: parseText(body.phone, 'phone', 'Số điện thoại', 30, errors),
    email,
    burialPlace: isDeceased ? parseText(body.burialPlace, 'burialPlace', 'Nơi an táng', 500, errors) : null,
    burialLat: isDeceased ? burialLat : null,
    burialLng: isDeceased ? burialLng : null,
    avatarMediaId: parseIntField(body.avatarMediaId, 'avatarMediaId', 'Ảnh đại diện', 1, Number.MAX_SAFE_INTEGER, errors),
    notes,
  };

  throwIfErrors(errors);
  return { person, relations };
}

export function parseId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw badRequest('ID không hợp lệ');
  return n;
}
