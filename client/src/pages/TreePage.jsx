import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import FamilyTree from '../components/FamilyTree/FamilyTree.jsx';
import PersonDetailPanel from '../components/PersonDetailPanel.jsx';
import PageError from '../components/PrivateNotice.jsx';
import RootCombobox from '../components/RootCombobox.jsx';
import {
  buildForest,
  buildIndex,
  collectParentKeys,
  findPath,
  generationMap,
  maxGeneration,
} from '../components/FamilyTree/buildTree.js';
import { matchName } from '../utils/format.js';

export default function TreePage() {
  const { user, canEdit, settings } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rootId = searchParams.get('root') ? Number(searchParams.get('root')) : null;

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [highlightId, setHighlightId] = useState(null);
  // Số đời hiển thị (tính từ người gốc đang xem), mặc định 3. depthInput = nội dung ô nhập (cho phép xoá tạm khi gõ).
  const [depth, setDepth] = useState(3);
  const [depthInput, setDepthInput] = useState('3');
  const [fitNonce, setFitNonce] = useState(0); // tăng lên để phả đồ tự căn vừa khung sau khi đổi số đời / mở / đóng
  // Các nhánh đang thu gọn. Gắn với `forest`: khi đổi dữ liệu hoặc người gốc thì tính lại theo số đời (xem bên dưới).
  const [collapseState, setCollapseState] = useState({ forest: null, set: new Set() });
  const setCollapsed = useCallback(
    (updater) => setCollapseState((cs) => ({ ...cs, set: typeof updater === 'function' ? updater(cs.set) : updater })),
    [],
  );
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingCenter, setPendingCenter] = useState(null);
  const treeRef = useRef(null);

  useEffect(() => {
    api
      .getTree()
      .then(setData)
      .catch(setError);
  }, [user?.id]);

  const index = useMemo(() => (data ? buildIndex(data) : null), [data]);
  // Cây toàn bộ dòng họ (dùng cho danh sách "Hiển thị từ" và để biết số đời thật của từng người)
  const fullForest = useMemo(() => (data ? buildForest(data, null) : []), [data]);
  const genOf = useMemo(() => generationMap(fullForest), [fullForest]);
  const forest = useMemo(() => {
    if (!data) return [];
    if (rootId == null) return fullForest;
    return buildForest(data, rootId, genOf.get(rootId) ?? 1);
  }, [data, rootId, fullForest, genOf]);
  const generations = useMemo(() => maxGeneration(forest), [forest]);
  const rootGen = forest[0]?.generation ?? 1; // đời thật của người gốc đang xem (toàn bộ = 1)
  const maxDepth = Math.max(1, generations - rootGen + 1);

  /** Thu gọn các nhánh để chỉ hiện `d` đời tính từ người gốc. */
  const collapseForDepth = useCallback(
    (d) => new Set(collectParentKeys(forest, rootGen + d - 1)),
    [forest, rootGen],
  );

  // Khi đổi dữ liệu / người gốc: áp số đời hiện tại ngay trong lần render này (không nhấp nháy cây đầy đủ)
  let collapsed = collapseState.set;
  if (collapseState.forest !== forest) {
    collapsed = collapseForDepth(depth);
    setCollapseState({ forest, set: collapsed });
  }

  const applyDepth = (d) => {
    setDepth(d);
    setCollapsed(collapseForDepth(d));
    setFitNonce((n) => n + 1);
  };
  const expandAll = () => {
    setDepth(maxDepth);
    setDepthInput(String(maxDepth));
    setCollapsed(new Set());
    setFitNonce((n) => n + 1);
  };
  const collapseAll = () => {
    setDepth(1);
    setDepthInput('1');
    setCollapsed(collapseForDepth(1));
    setFitNonce((n) => n + 1);
  };

  // Danh sách cho ô "Hiển thị từ": người trong họ (người chính của mỗi gia đình, không gồm dâu/rể),
  // nhóm theo đời của toàn bộ phả đồ, đúng thứ tự trên cây.
  const rootOptions = useMemo(() => {
    if (!data) return [];
    const groups = new Map();
    let level = fullForest;
    while (level.length) {
      const next = [];
      for (const n of level) {
        if (n.isRef) continue;
        if (!groups.has(n.generation)) groups.set(n.generation, []);
        groups.get(n.generation).push(n.person);
        next.push(...n.children);
      }
      level = next;
    }
    return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([gen, people]) => ({ gen, people }));
  }, [data, fullForest]);

  const results = useMemo(
    () =>
      data && query.trim()
        ? data.persons.filter((p) => matchName(p, query) || (p.aliasName && matchName({ fullName: p.aliasName }, query))).slice(0, 12)
        : [],
    [data, query],
  );

  // Sau khi cây render lại (mở nhánh...), căn giữa vào người cần tìm.
  useEffect(() => {
    if (pendingCenter == null) return;
    const id = requestAnimationFrame(() => {
      treeRef.current?.centerOn(pendingCenter);
      setPendingCenter(null);
    });
    return () => cancelAnimationFrame(id);
  }, [pendingCenter, collapsed, forest]);

  const toggle = useCallback((key) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }, []);

  /** Chọn 1 người, mở các nhánh chứa họ và căn giữa màn hình vào họ. */
  const goTo = useCallback(
    (personId) => {
      let path = findPath(forest, personId);
      if (!path && rootId != null) {
        // Người cần tìm nằm ngoài nhánh đang xem -> về toàn bộ dòng họ, áp số đời rồi mở đường tới người đó
        path = findPath(fullForest, personId);
        const set = new Set(collectParentKeys(fullForest, depth));
        (path || []).slice(0, -1).forEach((k) => set.delete(k));
        setCollapseState({ forest: fullForest, set });
        setSearchParams({});
      } else if (path) {
        setCollapsed((prev) => {
          const next = new Set(prev);
          path.slice(0, -1).forEach((k) => next.delete(k));
          return next;
        });
      }
      setSelectedId(personId);
      setHighlightId(personId);
      setPendingCenter(personId);
      setTimeout(() => setHighlightId((h) => (h === personId ? null : h)), 2500);
    },
    [forest, fullForest, rootId, depth, setSearchParams, setCollapsed],
  );

  const onSelect = useCallback(
    (personId, isRef) => {
      if (isRef) goTo(personId);
      else setSelectedId(personId);
    },
    [goTo],
  );

  const focusBranch = (personId) => {
    setCollapsed(new Set());
    setSearchParams({ root: String(personId) });
  };

  if (error) return <PageError error={error} />;
  if (!data) return <div className="page-loading">Đang tải phả đồ…</div>;

  if (data.persons.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🌱</div>
        <h2>Phả đồ chưa có thành viên nào</h2>
        <p>Hãy bắt đầu từ cụ thủy tổ (đời 1), hoặc từ chính bạn rồi thêm dần cha, ông.</p>
        <Link className="btn btn-primary" to={user ? '/admin/persons/new' : '/admin/login'}>
          {user ? '+ Thêm thành viên' : 'Đăng nhập để nhập liệu'}
        </Link>
      </div>
    );
  }

  const rootPerson = rootId != null ? index.byId.get(rootId) : null;

  return (
    <div className="tree-page">
      <div className="tree-toolbar no-print">
        <div className="search-box">
          <input
            type="search"
            placeholder="Tìm kiếm theo tên..."
            title="Gõ không dấu cũng được"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) {
                goTo(results[0].id);
                setSearchOpen(false);
              }
            }}
          />
          {searchOpen && query.trim() ? (
            <ul className="search-results">
              {results.length === 0 ? <li className="picker-empty">Không tìm thấy</li> : null}
              {results.map((p) => (
                <li
                  key={p.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    goTo(p.id);
                    setSearchOpen(false);
                  }}
                >
                  <span className={`dot dot-${p.gender || 'unknown'}`} />
                  {p.fullName}
                  {p.aliasName ? <small> ({p.aliasName})</small> : null}
                  {p.birthYear ? <small> — {p.birthYear}</small> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <label className="toolbar-field" title="Chọn người bắt đầu hiển thị phả đồ (người đó và con cháu)">
          Hiển thị từ
          <RootCombobox
            groups={rootOptions}
            // Mặc định (xem toàn bộ) hiển thị cụ ông đời 1 — người gốc đầu tiên của phả đồ
            value={rootPerson || fullForest[0]?.person || null}
            onChange={(p) => {
              setCollapsed(new Set());
              setSelectedId(null);
              // Chọn lại cụ đời 1 (khi phả đồ chỉ có 1 gốc) = xem toàn bộ dòng họ
              const isTopRoot = fullForest.length === 1 && fullForest[0].person.id === p.id;
              setSearchParams(isTopRoot ? {} : { root: String(p.id) });
            }}
          />
        </label>

        <div className="toolbar-group">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => treeRef.current?.zoomBy(1.2)} title="Phóng to">
            ＋
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => treeRef.current?.zoomBy(1 / 1.2)} title="Thu nhỏ">
            －
          </button>
        </div>

        <label className="toolbar-field" title={`Số đời hiển thị, tính từ người ở ô "Hiển thị từ" (tối đa ${maxDepth})`}>
          Số đời
          <input
            className="depth-input"
            type="number"
            min={1}
            max={maxDepth}
            value={depthInput}
            onChange={(e) => {
              setDepthInput(e.target.value);
              const n = Number(e.target.value);
              if (Number.isInteger(n) && n >= 1) applyDepth(Math.min(n, maxDepth));
            }}
            onBlur={() => setDepthInput(String(depth))}
          />
        </label>
        <div className="toolbar-group">
          <button type="button" className="btn btn-ghost btn-sm" onClick={expandAll} title="Hiện tất cả các đời">
            Mở toàn bộ
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={collapseAll} title="Chỉ hiện đời đầu tiên">
            Đóng toàn bộ
          </button>
        </div>

        <div className="tree-stats">
          {data.persons.length} người · {generations} đời
        </div>
      </div>

      <div className="tree-body">
        <FamilyTree
          ref={treeRef}
          forest={forest}
          collapsed={collapsed}
          onToggle={toggle}
          onSelect={onSelect}
          selectedId={selectedId}
          highlightId={highlightId}
          fitKey={`${rootId}-${data.persons.length}-${fitNonce}`}
        />
        {selectedId != null && index.byId.has(selectedId) ? (
          <PersonDetailPanel
            personId={selectedId}
            index={index}
            user={user}
            canEdit={canEdit}
            onClose={() => setSelectedId(null)}
            onNavigate={goTo}
            onFocusBranch={focusBranch}
          />
        ) : null}
      </div>

      <div className="tree-legend no-print">
        <span>
          <span className="legend-swatch male" /> Nam
        </span>
        <span>
          <span className="legend-swatch female" /> Nữ
        </span>
        <span>
          <span className="legend-swatch dead" /> Đã mất
        </span>
        <span>①② Số thứ tự của vợ</span>
        {settings?.origin ? <span>Nguyên quán: {settings.origin}</span> : null}
      </div>
    </div>
  );
}
