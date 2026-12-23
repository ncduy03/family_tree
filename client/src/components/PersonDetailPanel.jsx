import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, mediaUrl } from '../api/client.js';
import { GENDER_LABELS, formatBirth, formatDeath, spouseLabel } from '../utils/format.js';
import { countdownLabel, lunarDateText, nextMemorial } from '../utils/memorial.js';
import { WEEKDAYS } from '../utils/lunar.js';
import { comparePersons } from './FamilyTree/buildTree.js';
import { Avatar } from './FamilyTree/PersonCard.jsx';
import PrayerModal from './PrayerModal.jsx';
import { FEATURES } from '../config/features.js';

function RelationList({ title, people, onNavigate }) {
  if (!people.length) return null;
  return (
    <div className="detail-section">
      <h4>{title}</h4>
      <ul className="relation-list">
        {people.map((p) => (
          <li key={p.id}>
            <button type="button" className={`link-btn gender-text-${p.gender || 'unknown'}`} onClick={() => onNavigate(p.id)}>
              {p.fullName}
            </button>
            {p.birthYear ? <small> ({p.birthYear})</small> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

const Row = ({ label, value }) =>
  value ? (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  ) : null;

/** Panel bên phải hiển thị chi tiết 1 người (dữ liệu lấy từ index của cây). */
export default function PersonDetailPanel({ personId, index, user, canEdit, onClose, onNavigate, onFocusBranch }) {
  const person = index.byId.get(personId);
  const [media, setMedia] = useState([]);
  const [showPrayer, setShowPrayer] = useState(false);

  useEffect(() => {
    setMedia([]);
    if (!FEATURES.library) return; // tính năng Tư liệu đang tắt
    api
      .listMedia({ personId })
      .then(setMedia)
      .catch(() => {});
  }, [personId]);

  const memorial = useMemo(() => (person ? nextMemorial(person) : null), [person]);

  if (!person) return null;
  const load = (ids) => ids.map((id) => index.byId.get(id)).filter(Boolean).sort(comparePersons);
  const parents = load(index.parentsOf(personId));
  // Vợ/chồng giữ thứ tự hôn nhân (index đã sắp), không sắp lại theo năm sinh
  const spouses = index.spousesOf(personId).map((id) => index.byId.get(id)).filter(Boolean);
  const children = load(index.childrenOf(personId));
  const birth = formatBirth(person);
  const death = formatDeath(person);
  const hasCoords = person.burialLat != null && person.burialLng != null;

  return (
    <aside className="detail-panel">
      <button type="button" className="close-btn" onClick={onClose} aria-label="Đóng">
        ×
      </button>
      <div className={`detail-header gender-${person.gender || 'unknown'}`}>
        <Avatar person={person} className="detail-avatar" />
        <h3>{person.fullName}</h3>
        {person.hanNomName ? <div className="han-nom">{person.hanNomName}</div> : null}
        {person.isDeceased ? <span className="person-tag">Đã mất</span> : null}
      </div>

      <dl className="detail-info">
        <Row label="Tên húy/gọi" value={person.aliasName} />
        <Row label="Tên tự" value={person.courtesyName} />
        <Row label="Thụy hiệu" value={person.posthumousName} />
        <Row label="Giới tính" value={GENDER_LABELS[person.gender]} />
        <Row label="Ngày sinh" value={birth || 'Không rõ'} />
        {person.isDeceased ? <Row label="Ngày mất" value={death || 'Không rõ'} /> : null}
        <Row label="Thứ tự con" value={person.siblingOrder ? `Con thứ ${person.siblingOrder}` : null} />
        <Row label="Quê quán" value={person.hometown} />
        <Row label="Nghề nghiệp" value={person.occupation} />
        <Row label="Điện thoại" value={person.phone} />
        <Row label="Email" value={person.email} />
      </dl>

      {memorial ? (
        <div className="memorial-box">
          <div className="memorial-title">🕯 Ngày giỗ: {lunarDateText(memorial.lunar.day, memorial.lunar.month, memorial.lunar.leap)}</div>
          {memorial.lunar.derived ? <small className="muted">(tự tính từ ngày mất dương lịch)</small> : null}
          <div>
            Lần tới: <strong>{WEEKDAYS[memorial.date.getDay()]}, {memorial.date.toLocaleDateString('vi-VN')}</strong> —{' '}
            {countdownLabel(memorial.daysLeft)}
            {memorial.anniversary ? ` · giỗ lần thứ ${memorial.anniversary}` : ''}
          </div>
          {person.memorialHost ? <div>Người lo giỗ: {person.memorialHost}</div> : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPrayer(true)}>
            📜 Văn khấn
          </button>
        </div>
      ) : null}

      {person.isDeceased && (person.burialPlace || hasCoords) ? (
        <div className="detail-section">
          <h4>Mộ phần</h4>
          {person.burialPlace ? <p className="notes">{person.burialPlace}</p> : null}
          {hasCoords ? (
            <div className="btn-row">
              <a
                className="btn btn-secondary btn-sm"
                href={`https://www.google.com/maps/dir/?api=1&destination=${person.burialLat},${person.burialLng}`}
                target="_blank"
                rel="noreferrer"
              >
                🧭 Chỉ đường
              </a>
              <a
                className="btn btn-ghost btn-sm"
                href={`https://www.google.com/maps/search/?api=1&query=${person.burialLat},${person.burialLng}`}
                target="_blank"
                rel="noreferrer"
              >
                Xem bản đồ
              </a>
            </div>
          ) : null}
        </div>
      ) : null}

      {person.notes ? (
        <div className="detail-section">
          <h4>Tiểu sử / ghi chú</h4>
          <p className="notes">{person.notes}</p>
        </div>
      ) : null}

      <RelationList title="Cha / Mẹ" people={parents} onNavigate={onNavigate} />
      {spouses.length ? (
        <div className="detail-section">
          <h4>{spouses.length > 1 ? `Vợ / Chồng (${spouses.length})` : 'Vợ / Chồng'}</h4>
          <ul className="relation-list">
            {spouses.map((sp, i) => {
              const note = index.marriageOf?.(personId, sp.id)?.note;
              return (
                <li key={sp.id}>
                  {spouses.length > 1 ? <span className="muted">{spouseLabel(sp, i, spouses.length)}: </span> : null}
                  <button type="button" className={`link-btn gender-text-${sp.gender || 'unknown'}`} onClick={() => onNavigate(sp.id)}>
                    {sp.fullName}
                  </button>
                  {sp.birthYear ? <small> ({sp.birthYear})</small> : null}
                  {note ? <span className="marriage-note"> · {note}</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <RelationList title={`Con (${children.length})`} people={children} onNavigate={onNavigate} />

      {media.length ? (
        <div className="detail-section">
          <h4>Tư liệu ({media.length})</h4>
          <div className="mini-gallery">
            {media.map((m) =>
              m.mimeType.startsWith('image/') ? (
                <a key={m.id} href={mediaUrl(m.id)} target="_blank" rel="noreferrer" title={m.title || ''}>
                  <img src={mediaUrl(m.id)} alt={m.title || ''} loading="lazy" />
                </a>
              ) : (
                <a key={m.id} className="pdf-thumb" href={mediaUrl(m.id)} target="_blank" rel="noreferrer" title={m.title || ''}>
                  📄
                </a>
              ),
            )}
          </div>
        </div>
      ) : null}

      <div className="detail-actions">
        <button type="button" className="btn btn-secondary" onClick={() => onFocusBranch(personId)}>
          🌿 Xem nhánh từ người này
        </button>
        {user ? (
          <Link className="btn btn-primary" to={`/admin/persons/${personId}/edit`}>
            ✏️ {canEdit ? 'Sửa thông tin' : 'Đề xuất sửa'}
          </Link>
        ) : null}
      </div>

      {showPrayer && memorial ? <PrayerModal person={person} memorial={memorial} onClose={() => setShowPrayer(false)} /> : null}
    </aside>
  );
}
