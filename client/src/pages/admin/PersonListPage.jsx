import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { GENDER_LABELS, matchName } from '../../utils/format.js';
import { buildForest, generationMap } from '../../components/FamilyTree/buildTree.js';

const dash = <span className="muted">—</span>;

const PAGE_SIZE = 25;

/** Tách cha / mẹ theo giới tính; người chưa rõ giới tính điền vào ô còn trống. */
function splitParents(parents = []) {
  let father = parents.find((x) => x.gender === 'male') || null;
  let mother = parents.find((x) => x.gender === 'female') || null;
  for (const x of parents) {
    if (x === father || x === mother) continue;
    if (!father) father = x;
    else if (!mother) mother = x;
  }
  return { father, mother };
}

export default function PersonListPage() {
  const { canEdit } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [persons, setPersons] = useState(null);
  const [genOf, setGenOf] = useState(() => new Map()); // personId -> đời (tính từ phả đồ)
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(location.state?.flash || '');
  const [query, setQuery] = useState('');
  const [genFilter, setGenFilter] = useState(''); // '' = tất cả các đời
  const [gender, setGender] = useState(''); // '' | male | female | other | unknown
  const [page, setPage] = useState(1);

  const load = () =>
    Promise.all([api.listPersons(), api.getTree()])
      .then(([list, tree]) => {
        setPersons(list);
        setGenOf(generationMap(buildForest(tree)));
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
    if (location.state?.flash) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(''), 4000);
    return () => clearTimeout(t);
  }, [flash]);

  const filtered = useMemo(() => {
    if (!persons) return [];
    return persons
      .filter((p) => !query || matchName(p, query))
      .filter((p) => !genFilter || genOf.get(p.id) === Number(genFilter))
      .filter((p) => !gender || (gender === 'unknown' ? !p.gender : p.gender === gender))
      // Theo đời (đời 1 trước), cùng đời thì theo năm sinh
      .sort((a, b) => (genOf.get(a.id) ?? 999) - (genOf.get(b.id) ?? 999) || (a.birthYear ?? 9999) - (b.birthYear ?? 9999) || a.id - b.id);
  }, [persons, query, genOf, genFilter, gender]);

  // Danh sách các đời đang có (cho ô lọc)
  const genList = useMemo(() => [...new Set(genOf.values())].sort((a, b) => a - b), [genOf]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const remove = async (p) => {
    const rel = p.parents.length + p.spouses.length + p.childCount;
    const msg = rel
      ? `Xoá "${p.fullName}"?\nToàn bộ ${rel} liên kết (cha mẹ/vợ chồng/con) của người này cũng sẽ bị xoá. Không thể hoàn tác.`
      : `Xoá "${p.fullName}"? Không thể hoàn tác.`;
    if (!window.confirm(msg)) return;
    try {
      await api.deletePerson(p.id);
      setFlash(`Đã xoá "${p.fullName}"`);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="container wide">
      <div className="page-header">
        <div>
          <h2>Quản lý thành viên</h2>
          <p className="muted">{persons ? `${persons.length} thành viên trong dòng họ` : 'Đang tải…'}</p>
        </div>
        <Link className="btn btn-primary" to="/admin/persons/new">
          {canEdit ? '+ Thêm thành viên' : '+ Đề xuất thêm thành viên'}
        </Link>
      </div>

      {flash ? <div className="alert alert-success">{flash}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="filters">
        <input
          type="search"
          placeholder="Tìm kiếm theo tên..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Lọc theo đời"
          value={genFilter}
          onChange={(e) => {
            setGenFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả các đời</option>
          {genList.map((g) => (
            <option key={g} value={g}>
              Đời {g}
            </option>
          ))}
        </select>
        <select
          aria-label="Lọc theo giới tính"
          value={gender}
          onChange={(e) => {
            setGender(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả giới tính</option>
          <option value="male">Nam</option>
          <option value="female">Nữ</option>
          <option value="other">Khác</option>
          <option value="unknown">Chưa rõ</option>
        </select>
        {query || genFilter || gender ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setQuery('');
              setGenFilter('');
              setGender('');
              setPage(1);
            }}
          >
            Xoá lọc
          </button>
        ) : null}
      </div>
      {persons && (query || genFilter || gender) ? (
        <p className="muted filter-count">Tìm thấy {filtered.length} người</p>
      ) : null}

      <div className="card table-wrap">
        <table className="table compact">
          <thead>
            <tr>
              <th>Họ và tên</th>
              <th className="center">Đời</th>
              <th>Giới tính</th>
              <th className="center">Năm sinh</th>
              <th className="center">Năm mất</th>
              <th>Cha</th>
              <th>Mẹ</th>
              <th>Vợ / Chồng</th>
              <th className="center">Số con</th>
              <th className="right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {persons && rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="center muted">
                  {persons.length === 0 ? 'Chưa có thành viên nào. Bấm "+ Thêm thành viên" để bắt đầu.' : 'Không có kết quả phù hợp.'}
                </td>
              </tr>
            ) : null}
            {rows.map((p) => {
              const { father, mother } = splitParents(p.parents);
              return (
              <tr key={p.id}>
                <td className="nowrap">
                  <Link to={`/admin/persons/${p.id}/edit`} className="strong">
                    {p.fullName}
                  </Link>
                </td>
                <td className="center">{genOf.get(p.id) ?? dash}</td>
                <td>{GENDER_LABELS[p.gender] || dash}</td>
                {/* Không rõ năm (hoặc còn sống với cột Năm mất) -> dấu gạch */}
                <td className="center tabular">{p.birthYear ?? dash}</td>
                <td className="center tabular">{(p.isDeceased && p.deathYear) || dash}</td>
                <td>{father ? father.fullName : <span className="muted">—</span>}</td>
                <td>{mother ? mother.fullName : <span className="muted">—</span>}</td>
                <td>{p.spouses.map((x) => x.fullName).join(', ') || <span className="muted">—</span>}</td>
                <td className="center">{p.childCount || <span className="muted">0</span>}</td>
                <td className="right nowrap">
                  <Link className="btn btn-ghost btn-sm" to={`/?root=${p.id}`} title="Xem nhánh trên cây">
                    🌿
                  </Link>
                  <Link className="btn btn-ghost btn-sm" to={`/admin/persons/${p.id}/edit`}>
                    {canEdit ? 'Sửa' : 'Đề xuất sửa'}
                  </Link>
                  {canEdit ? (
                    <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => remove(p)}>
                      Xoá
                    </button>
                  ) : null}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="pagination">
          <button type="button" className="btn btn-ghost btn-sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>
            ‹ Trước
          </button>
          <span>
            Trang {current}/{totalPages}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={current >= totalPages}
            onClick={() => setPage(current + 1)}
          >
            Sau ›
          </button>
        </div>
      ) : null}
    </div>
  );
}
