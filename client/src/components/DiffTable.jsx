import { displayValue } from '../utils/personFields.js';

/** Bảng so sánh trước / sau. rows từ diffPerson(). */
export default function DiffTable({ rows, nameOf, beforeLabel = 'Trước', afterLabel = 'Sau' }) {
  if (!rows.length) return <p className="muted small-text">Không có thay đổi nào về thông tin.</p>;
  return (
    <table className="table diff-table">
      <thead>
        <tr>
          <th>Trường</th>
          <th>{beforeLabel}</th>
          <th>{afterLabel}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td className="strong">{r.label}</td>
            <td className="diff-old">{displayValue(r.key, r.before, nameOf)}</td>
            <td className="diff-new">{displayValue(r.key, r.after, nameOf)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
