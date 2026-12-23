export const GENDER_LABELS = { male: 'Nam', female: 'Nữ', other: 'Khác' };

const WIFE_ORD = ['cả', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
const HUSBAND_ORD = ['thứ nhất', 'thứ hai', 'thứ ba', 'thứ tư', 'thứ năm'];

/**
 * Nhãn vợ/chồng theo thứ tự hôn nhân (chỉ có ý nghĩa khi có từ 2 vợ/chồng):
 * vợ -> "Vợ cả", "Vợ hai"...; chồng -> "Chồng thứ nhất"...; 1 vợ/chồng -> "Vợ" / "Chồng".
 * @param {object} spouse  người vợ/chồng (cần gender)
 * @param {number} index   vị trí 0-based trong danh sách đã sắp theo thứ tự hôn nhân
 * @param {number} total   tổng số vợ/chồng
 */
export function spouseLabel(spouse, index, total) {
  const female = spouse.gender === 'female';
  const male = spouse.gender === 'male';
  if (total < 2) return female ? 'Vợ' : male ? 'Chồng' : 'Vợ/Chồng';
  if (female) return `Vợ ${WIFE_ORD[index] || `thứ ${index + 1}`}`;
  if (male) return `Chồng ${HUSBAND_ORD[index] || `thứ ${index + 1}`}`;
  return `Vợ/chồng thứ ${index + 1}`;
}

/** Số tròn ①②③… cho huy hiệu trên phả đồ. */
export const circledNumber = (n) => (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : String(n));

const pad = (n) => String(n).padStart(2, '0');

/**
 * Định dạng ngày từ các phần có thể thiếu.
 * (12, 5, 1950) -> "12/05/1950"; (null, 5, 1950) -> "05/1950"; (null, null, 1950) -> "1950"; (12, 5, null) -> "12/05"
 */
export function formatDateParts(day, month, year) {
  if (day && month && year) return `${pad(day)}/${pad(month)}/${year}`;
  if (month && year) return `${pad(month)}/${year}`;
  if (day && month) return `${pad(day)}/${pad(month)}`;
  if (year) return String(year);
  if (month) return `tháng ${month}`;
  if (day) return `ngày ${day}`;
  return '';
}

export const UNKNOWN = 'Không rõ';

/**
 * Dòng năm trên thẻ phả đồ, xử lý trường hợp không rõ năm:
 *  đã mất: "1920 – 1995" · "1920 – ?" · "? – 1995" · "Không rõ năm" (không rõ cả hai)
 *  còn sống: "1998" · "Không rõ năm sinh"
 *  (giữ ngắn vì độ rộng mọi thẻ = dòng chữ dài nhất)
 */
export function yearsLabel(p) {
  if (p.isDeceased) {
    if (!p.birthYear && !p.deathYear) return 'Không rõ năm';
    return `${p.birthYear || '?'} – ${p.deathYear || '?'}`;
  }
  return p.birthYear ? String(p.birthYear) : 'Không rõ năm sinh';
}

export const formatBirth = (p) => formatDateParts(p.birthDay, p.birthMonth, p.birthYear);
export const formatDeath = (p) => formatDateParts(p.deathDay, p.deathMonth, p.deathYear);

/** "1920 – 1995", "1950", "1920 – ?" ... dùng trên thẻ trong cây. */
export function formatLifespan(p) {
  const b = p.birthYear ? String(p.birthYear) : '';
  if (p.isDeceased) return `${b || '?'} – ${p.deathYear || '?'}`;
  return b;
}

/** Bỏ dấu tiếng Việt để tìm kiếm. */
export function normalizeText(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export const matchName = (person, query) => normalizeText(person.fullName).includes(normalizeText(query));
