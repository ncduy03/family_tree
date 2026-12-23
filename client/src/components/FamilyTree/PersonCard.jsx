import { mediaUrl } from '../../api/client.js';
import { circledNumber, yearsLabel } from '../../utils/format.js';

export function Avatar({ person, className = 'avatar' }) {
  if (person.avatarMediaId) {
    return <img className={`${className} avatar-img`} src={mediaUrl(person.avatarMediaId)} alt="" loading="lazy" draggable={false} />;
  }
  // Mặc định: chữ cái đầu của TÊN (từ cuối trong họ tên), vd "Nguyễn Văn Phúc" -> "P"
  const initial = (person.fullName || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase();
  return (
    <span className={`${className} avatar-initial`} aria-hidden="true">
      {initial}
    </span>
  );
}

/** Dòng năm (có xử lý không rõ năm sinh / năm mất) — xem yearsLabel trong utils/format.js */
const yearsText = yearsLabel;

/**
 * Thẻ dọc: ảnh ở trên, dưới là họ tên / năm sinh – năm mất.
 * Chiều cao cố định, độ rộng lấy từ biến CSS --card-w (bằng nhau cho mọi thẻ).
 * data-gen dùng để vẽ dải "Đời"; data-node-id để căn giữa khi tìm kiếm.
 */
export default function PersonCard({
  person,
  generation,
  isRef,
  isSpouse,
  selected,
  highlighted,
  note,
  badge,
  badgeTitle,
  onClick,
}) {
  const classes = [
    'person-card',
    `gender-${person.gender || 'unknown'}`,
    person.isDeceased && 'deceased',
    isRef && 'is-ref',
    isSpouse && 'is-spouse',
    selected && 'selected',
    highlighted && 'highlighted',
  ]
    .filter(Boolean)
    .join(' ');

  let sub = null;
  if (isRef) sub = <span className="pc-sub note">↪ xem ở nhánh khác</span>;

  // Thẻ chỉ hiện ảnh + họ tên + năm; "con bà ...", "vợ hai" đưa vào tooltip khi rê chuột
  const title = [person.fullName, person.aliasName && `(${person.aliasName})`, note].filter(Boolean).join(' · ');

  return (
    <button
      type="button"
      className={classes}
      data-node-id={isRef ? undefined : person.id}
      data-gen={generation}
      onClick={() => onClick?.(person.id, !!isRef)}
      title={isRef ? 'Người này đã hiển thị ở nhánh khác — bấm để xem' : title}
    >
      {badge ? (
        // Một người nhiều vợ/chồng: số thứ tự của bà (trên thẻ vợ) và số của mẹ (trên thẻ con)
        <span className={`pc-badge ${isSpouse ? 'spouse' : 'child'}`} title={badgeTitle}>
          {circledNumber(badge)}
        </span>
      ) : null}
      <Avatar person={person} />
      <span className="pc-text">
        <span className="person-name">{person.fullName}</span>
        <span className="person-years">{yearsText(person) || ' '}</span>
        {isRef ? sub : null}
      </span>
    </button>
  );
}
