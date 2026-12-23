/** Nhãn hiển thị cho các trường của thành viên (dùng ở trang đề xuất, nhật ký). */
export const PERSON_FIELD_LABELS = {
  fullName: 'Họ và tên',
  aliasName: 'Tên húy / thường gọi',
  courtesyName: 'Tên tự',
  posthumousName: 'Thụy hiệu',
  hanNomName: 'Tên Hán Nôm',
  gender: 'Giới tính',
  birthDay: 'Ngày sinh',
  birthMonth: 'Tháng sinh',
  birthYear: 'Năm sinh',
  isDeceased: 'Đã mất',
  deathDay: 'Ngày mất',
  deathMonth: 'Tháng mất',
  deathYear: 'Năm mất',
  deathLunarDay: 'Ngày giỗ (âm)',
  deathLunarMonth: 'Tháng giỗ (âm)',
  deathLunarLeap: 'Giỗ tháng nhuận',
  memorialHost: 'Người lo giỗ',
  siblingOrder: 'Thứ tự con',
  hometown: 'Quê quán',
  occupation: 'Nghề nghiệp',
  phone: 'Điện thoại',
  email: 'Email',
  burialPlace: 'Nơi an táng',
  burialLat: 'Vĩ độ mộ',
  burialLng: 'Kinh độ mộ',
  avatarMediaId: 'Ảnh đại diện',
  notes: 'Tiểu sử / ghi chú',
  parentIds: 'Cha / Mẹ',
  spouseIds: 'Vợ / Chồng (theo thứ tự)',
  childIds: 'Con',
};

const GENDER = { male: 'Nam', female: 'Nữ', other: 'Khác' };

const norm = (v) => (v === '' || v === undefined ? null : v);

/** Giá trị hiển thị. `nameOf(id)` để đổi id -> tên cho các trường quan hệ. */
export function displayValue(key, value, nameOf = (id) => `#${id}`) {
  const v = norm(value);
  if (v === null) return '—';
  if (Array.isArray(v)) return v.length ? v.map(nameOf).join(', ') : '—';
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (key === 'gender') return GENDER[v] || v;
  return String(v);
}

/**
 * So sánh 2 trạng thái thành viên (dạng phẳng: trường + parentIds/spouseIds/childIds).
 * @returns {Array<{ key, label, before, after }>}
 */
export function diffPerson(before = {}, after = {}) {
  const rows = [];
  for (const [key, label] of Object.entries(PERSON_FIELD_LABELS)) {
    if (!(key in after) && !(key in before)) continue;
    let a = norm(before[key]);
    let b = norm(after[key]);
    if (Array.isArray(a) || Array.isArray(b)) {
      // spouseIds giữ nguyên thứ tự (= thứ tự hôn nhân) để thấy được việc đổi vợ cả / vợ hai
      const keepOrder = key === 'spouseIds';
      a = [...(a || [])].map(Number);
      b = [...(b || [])].map(Number);
      if (!keepOrder) {
        a.sort((x, y) => x - y);
        b.sort((x, y) => x - y);
      }
      if (!(key in after)) continue; // quan hệ không gửi = giữ nguyên
      if (JSON.stringify(a) === JSON.stringify(b)) continue;
    } else {
      if (typeof a === 'boolean' || typeof b === 'boolean') {
        a = !!a;
        b = !!b;
      } else if (a !== null && b !== null && !Number.isNaN(Number(a)) && !Number.isNaN(Number(b)) && typeof a !== 'object') {
        if (Number(a) === Number(b)) continue;
      }
      if (String(a ?? '') === String(b ?? '')) continue;
    }
    rows.push({ key, label, before: a, after: b });
  }
  return rows;
}

/** Ảnh chụp nhật ký { person, parentIds, ... } -> dạng phẳng. */
export const flattenSnapshot = (snap) => (snap ? { ...snap.person, parentIds: snap.parentIds, spouseIds: snap.spouseIds, childIds: snap.childIds } : {});

/** Chi tiết API (parents/spouses/children) -> dạng phẳng. */
export const flattenDetail = (p) =>
  p ? { ...p, parentIds: p.parents?.map((x) => x.id), spouseIds: p.spouses?.map((x) => x.id), childIds: p.children?.map((x) => x.id) } : {};
