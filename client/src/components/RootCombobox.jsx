import { useEffect, useMemo, useRef, useState } from 'react';
import { matchName } from '../utils/format.js';

const labelOf = (p) => (p ? `${p.fullName}${p.birthYear ? ` (${p.birthYear})` : ''}` : '');

/**
 * Combo box "Hiển thị từ": gõ để tìm (không dấu cũng được), danh sách nhóm theo đời.
 * @param {{
 *   groups: Array<{ gen: number, people: object[] }>,   // người trong họ theo đời
 *   value: object|null,                                 // người đang được chọn làm gốc
 *   onChange: (person) => void,
 * }} props
 */
export default function RootCombobox({ groups, value, onChange }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Danh sách phẳng sau khi lọc (để điều khiển bằng phím mũi tên)
  const filtered = useMemo(() => {
    const q = query.trim();
    return groups
      .map((g) => ({ gen: g.gen, people: q ? g.people.filter((p) => matchName(p, q)) : g.people }))
      .filter((g) => g.people.length);
  }, [groups, query]);
  const flat = useMemo(() => filtered.flatMap((g) => g.people), [filtered]);

  useEffect(() => setActive(0), [query]);

  // Giữ mục đang chọn bằng phím trong vùng nhìn thấy
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (p) => {
    onChange(p);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  let idx = -1;
  return (
    <div className="combo">
      <input
        ref={inputRef}
        className="combo-input"
        role="combobox"
        aria-expanded={open}
        aria-label="Hiển thị phả đồ bắt đầu từ"
        value={open ? query : labelOf(value)}
        placeholder={labelOf(value) || 'Gõ tên để tìm…'}
        onFocus={() => {
          setOpen(true);
          setQuery('');
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, flat.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (flat[active]) choose(flat[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
      />
      <span className="combo-caret" aria-hidden="true">
        ▾
      </span>
      {open ? (
        <ul className="combo-menu" ref={listRef} role="listbox">
          {flat.length === 0 ? <li className="picker-empty">Không tìm thấy</li> : null}
          {filtered.map((g) => (
            <li key={g.gen} className="combo-group" role="presentation">
              <div className="combo-group-label">Đời {g.gen}</div>
              <ul>
                {g.people.map((p) => {
                  idx += 1;
                  const i = idx;
                  return (
                    <li
                      key={p.id}
                      data-idx={i}
                      role="option"
                      aria-selected={value?.id === p.id}
                      className={`combo-option ${i === active ? 'active' : ''} ${value?.id === p.id ? 'selected' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(p)}
                    >
                      <span className={`dot dot-${p.gender || 'unknown'}`} />
                      {p.fullName}
                      {p.birthYear ? <small> — {p.birthYear}</small> : null}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
