import { useMemo, useRef, useState } from 'react';
import { matchName } from '../utils/format.js';

/**
 * Ô chọn nhiều thành viên có tìm kiếm (không phân biệt dấu).
 * @param {{
 *   label: string, value: number[], onChange: (ids: number[]) => void,
 *   persons: Array<{id:number, fullName:string, birthYear?:number, gender?:string}>,
 *   excludeIds?: number[], max?: number, placeholder?: string, error?: string, hint?: string
 * }} props
 */
export default function PersonPicker({ label, value, onChange, persons, excludeIds = [], max, placeholder, error, hint }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const byId = useMemo(() => new Map(persons.map((p) => [p.id, p])), [persons]);

  const options = useMemo(() => {
    const blocked = new Set([...value, ...excludeIds]);
    return persons
      .filter((p) => !blocked.has(p.id) && (!query || matchName(p, query)))
      .slice(0, 30);
  }, [persons, value, excludeIds, query]);

  const full = max != null && value.length >= max;

  const add = (id) => {
    onChange([...value, id]);
    setQuery('');
    inputRef.current?.focus();
  };

  return (
    <div className="field">
      <label>{label}</label>
      <div className={`picker ${error ? 'has-error' : ''}`}>
        {value.map((id) => {
          const p = byId.get(id);
          return (
            <span key={id} className={`chip chip-${p?.gender || 'unknown'}`}>
              {p ? p.fullName : `#${id}`}
              {p?.birthYear ? <small> ({p.birthYear})</small> : null}
              <button type="button" aria-label="Bỏ chọn" onClick={() => onChange(value.filter((v) => v !== id))}>
                ×
              </button>
            </span>
          );
        })}
        {!full && (
          <input
            ref={inputRef}
            value={query}
            placeholder={value.length ? '' : placeholder || 'Gõ tên để tìm…'}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (options[0]) add(options[0].id);
              } else if (e.key === 'Backspace' && !query && value.length) {
                onChange(value.slice(0, -1));
              }
            }}
          />
        )}
        {open && !full && (
          <ul className="picker-menu">
            {options.length === 0 ? (
              <li className="picker-empty">Không có kết quả</li>
            ) : (
              options.map((p) => (
                <li key={p.id} onMouseDown={(e) => e.preventDefault()} onClick={() => add(p.id)}>
                  <span className={`dot dot-${p.gender || 'unknown'}`} />
                  {p.fullName}
                  {p.birthYear ? <small> — {p.birthYear}</small> : null}
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      {error ? <div className="field-error">{error}</div> : hint ? <div className="field-hint">{hint}</div> : null}
    </div>
  );
}
