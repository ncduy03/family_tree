import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import TreeNode from './TreeNode.jsx';

const MIN_SCALE = 0.15;
const MAX_SCALE = 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Phần cố định trong thẻ ngoài chữ (thẻ dọc: ảnh ở trên): padding 2×10 + viền 2
const CARD_CHROME = 20 + 2;
const MIN_CARD_W = 120;
const LABEL_GUTTER = 84; // độ rộng cột nhãn "Đời" ở lề TRÁI khung nhìn

/**
 * Khung xem phả đồ: kéo (pan), thu phóng (zoom), dải "Đời" và đường nối SVG.
 * Ref expose: { fit(), zoomBy(factor), reset(), centerOn(personId) }
 *
 * Sau mỗi lần render:
 *  1. Đo chữ dài nhất trong các thẻ -> đặt --card-w (mọi thẻ rộng bằng nhau, tên không xuống dòng).
 *  2. Đo vị trí thẻ -> vẽ đường nối: từ giữa gạch "=" của cặp cha mẹ (hoặc giữa thẻ nếu không có vợ/chồng)
 *     xuống thanh ngang, rồi nối thẳng vào THẺ NGƯỜI CON CÙNG HUYẾT THỐNG (thẻ đầu tiên của mỗi cặp).
 *  3. Gom thẻ theo data-gen -> dải nền theo đời, nhãn "Đời N" ở lề trái khung nhìn.
 */
const FamilyTree = forwardRef(function FamilyTree(
  { forest, collapsed, onToggle, onSelect, selectedId, highlightId, fitKey },
  ref,
) {
  const viewportRef = useRef(null);
  const contentRef = useRef(null);
  const treeRef = useRef(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const drag = useRef(null);
  const moved = useRef(false);
  const userMoved = useRef(false); // người dùng đã tự kéo/zoom -> không tự căn lại nữa
  const [cardW, setCardW] = useState(null);
  const [geo, setGeo] = useState({ paths: [], rows: [], w: 0, h: 0 });

  /* ---------- 1. Độ rộng thẻ ---------- */
  const measureCards = useCallback(() => {
    const tree = treeRef.current;
    if (!tree) return;
    let max = 0;
    tree.querySelectorAll('.pc-text > span').forEach((el) => {
      max = Math.max(max, el.scrollWidth);
    });
    const w = Math.max(MIN_CARD_W, Math.ceil(max) + CARD_CHROME + 2);
    setCardW((prev) => (prev === w ? prev : w));
  }, []);

  useLayoutEffect(() => {
    measureCards();
  }, [forest, collapsed, measureCards]);

  // Font web tải xong sau lần render đầu -> đo lại
  useEffect(() => {
    document.fonts?.ready?.then(() => measureCards());
  }, [measureCards]);

  /* ---------- 2 + 3. Đường nối & dải đời ---------- */
  const computeGeometry = useCallback(() => {
    const ct = contentRef.current;
    const tree = treeRef.current;
    if (!ct || !tree) return;
    const base = ct.getBoundingClientRect();
    const s = viewRef.current.scale || 1;
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      return { x: (r.left - base.left) / s, y: (r.top - base.top) / s, w: r.width / s, h: r.height / s };
    };

    const couples = new Map();
    tree.querySelectorAll('[data-couple]').forEach((el) => couples.set(el.dataset.couple, el));

    const paths = [];
    const walk = (node) => {
      if (node.isRef || !node.children.length || collapsed.has(node.key)) return;
      const coupleEl = couples.get(node.key);
      const mainEl = coupleEl?.querySelector(':scope > .person-card');
      if (!mainEl) return;
      const m = rel(mainEl);
      const sy = m.y + m.h;
      // Gạch nối thứ i đứng ngay trước thẻ vợ/chồng thứ i (vợ cả, vợ hai...)
      const links = [...coupleEl.querySelectorAll(':scope > .couple-link')].map((l) => {
        const r = rel(l);
        return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      });
      // Điểm xuất phát theo nhóm mẹ: con bà thứ k đi xuống TỪ CHÍNH GẠCH NỐI giữa bố và bà k
      // (nối liền với gạch vợ chồng, không bị hở); không rõ mẹ (motherIndex = 0) thì từ đáy thẻ người trong họ.
      const origin = (motherIndex) =>
        motherIndex >= 1 && links[motherIndex - 1] ? links[motherIndex - 1] : { x: m.x + m.w / 2, y: sy };

      const groups = new Map(); // motherIndex -> [{x, y}]
      for (const c of node.children) {
        const el = couples.get(c.key)?.querySelector(':scope > .person-card');
        if (!el) continue;
        const r = rel(el);
        const g = c.motherIndex ?? 0;
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push({ x: r.x + r.w / 2, y: r.y });
      }
      const groupKeys = [...groups.keys()].sort((a, b) => a - b);
      groupKeys.forEach((g, gi) => {
        const kids = groups.get(g);
        const { x: sx, y: oy } = origin(g);
        const top = Math.min(...kids.map((k) => k.y));
        // Nhiều nhóm mẹ: thanh ngang mỗi nhóm lệch nhau 8px để không chồng lên nhau
        const stagger = groupKeys.length > 1 ? (gi - (groupKeys.length - 1) / 2) * 8 : 0;
        const busY = sy + (top - sy) / 2 + stagger;
        const xs = [sx, ...kids.map((k) => k.x)];
        paths.push(`M${sx},${oy} V${busY} M${Math.min(...xs)},${busY} H${Math.max(...xs)}`);
        for (const k of kids) paths.push(`M${k.x},${busY} V${k.y}`);
      });
      node.children.forEach(walk);
    };
    forest.forEach(walk);

    // Dải theo đời
    const byGen = new Map();
    tree.querySelectorAll('.person-card[data-gen]').forEach((el) => {
      const g = Number(el.dataset.gen);
      const r = rel(el);
      const cur = byGen.get(g) || { top: Infinity, bottom: -Infinity };
      cur.top = Math.min(cur.top, r.y);
      cur.bottom = Math.max(cur.bottom, r.y + r.h);
      byGen.set(g, cur);
    });
    const gens = [...byGen.keys()].sort((a, b) => a - b);
    const rows = gens.map((g, i) => {
      const cur = byGen.get(g);
      const prev = byGen.get(gens[i - 1]);
      const next = byGen.get(gens[i + 1]);
      const half = (next ? next.top - cur.bottom : prev ? cur.top - prev.bottom : 40) / 2;
      const halfTop = prev ? (cur.top - prev.bottom) / 2 : half;
      return { gen: g, top: cur.top - halfTop, bottom: cur.bottom + half };
    });

    setGeo({ paths, rows, w: tree.offsetWidth, h: tree.offsetHeight });
  }, [forest, collapsed]);

  useLayoutEffect(() => {
    computeGeometry();
  }, [computeGeometry, cardW, selectedId]);

  /* ---------- Pan / zoom ---------- */
  const fit = useCallback(() => {
    const vp = viewportRef.current;
    const ct = contentRef.current;
    if (!vp || !ct) return;
    // Chừa cột bên trái cho nhãn "Đời N" để nhãn không đè lên thẻ
    const vw = vp.clientWidth - LABEL_GUTTER;
    const vh = vp.clientHeight;
    const cw = ct.offsetWidth;
    const ch = ct.offsetHeight;
    const scale = clamp(Math.min((vw - 40) / cw, (vh - 40) / ch, 1), MIN_SCALE, 1);
    setView({ x: LABEL_GUTTER + (vw - cw * scale) / 2, y: Math.max(20, (vh - ch * scale) / 2), scale });
  }, []);

  const zoomAt = useCallback((factor, cx, cy) => {
    userMoved.current = true;
    setView((v) => {
      const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE);
      const k = scale / v.scale;
      return { scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
    });
  }, []);

  const centerOn = useCallback((personId) => {
    const vp = viewportRef.current;
    const ct = contentRef.current;
    const el = ct?.querySelector(`[data-node-id="${personId}"]`);
    if (!el) return false;
    const { scale: s0 } = viewRef.current;
    const er = el.getBoundingClientRect();
    const cr = ct.getBoundingClientRect();
    const ox = (er.left - cr.left + er.width / 2) / s0;
    const oy = (er.top - cr.top + er.height / 2) / s0;
    const scale = Math.max(s0, 0.8);
    userMoved.current = true;
    setView({ scale, x: vp.clientWidth / 2 - ox * scale, y: vp.clientHeight / 3 - oy * scale });
    return true;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      fit,
      centerOn,
      reset: () => setView((v) => ({ ...v, scale: 1 })),
      zoomBy: (factor) => {
        const vp = viewportRef.current;
        zoomAt(factor, vp.clientWidth / 2, vp.clientHeight / 2);
      },
    }),
    [fit, centerOn, zoomAt],
  );

  // Tự căn vừa màn hình khi đổi dữ liệu / gốc hiển thị, và mỗi khi độ rộng thẻ đổi (vd font web tải xong)
  // — chỉ khi người dùng CHƯA tự kéo/zoom kể từ lần đổi dữ liệu gần nhất.
  const lastFitKey = useRef(null);
  useLayoutEffect(() => {
    if (lastFitKey.current !== fitKey) {
      lastFitKey.current = fitKey;
      userMoved.current = false;
    }
    if (!userMoved.current) fit();
  }, [fitKey, cardW, fit]);

  useEffect(() => {
    const vp = viewportRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - rect.left, e.clientY - rect.top);
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current = { sx: e.clientX, sy: e.clientY, x: viewRef.current.x, y: viewRef.current.y };
    moved.current = false;
    const onMove = (ev) => {
      const d = drag.current;
      if (!d) return;
      const dx = ev.clientX - d.sx;
      const dy = ev.clientY - d.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) {
        moved.current = true;
        userMoved.current = true;
      }
      if (moved.current) setView((v) => ({ ...v, x: d.x + dx, y: d.y + dy }));
    };
    const onUp = () => {
      drag.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="tree-viewport" ref={viewportRef} onPointerDown={onPointerDown}>
      <div className="gen-bands" aria-hidden="true">
        {geo.rows.map((r) => (
          <div
            key={r.gen}
            className={`gen-band ${r.gen % 2 ? 'odd' : 'even'}`}
            style={{ top: view.y + r.top * view.scale, height: (r.bottom - r.top) * view.scale }}
          />
        ))}
      </div>
      {/* Nhãn đời nằm TRÊN cây để không bị thẻ che, nhưng không chặn thao tác chuột */}
      <div className="gen-labels" aria-hidden="true">
        {geo.rows.map((r) => (
          <span
            key={r.gen}
            // Thu nhỏ nhãn khi zoom xa (hàng thấp hơn ~30px) để các nhãn không chồng lên nhau
            className={`gen-label ${(r.bottom - r.top) * view.scale < 30 ? 'tight' : ''}`}
            style={{ top: view.y + ((r.top + r.bottom) / 2) * view.scale, left: 12 }}
          >
            Đời {r.gen}
          </span>
        ))}
      </div>
      <div
        className="tree-content"
        ref={contentRef}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        onClickCapture={(e) => {
          // Vừa kéo xong thì không coi là click vào thẻ.
          if (moved.current) {
            e.stopPropagation();
            e.preventDefault();
            moved.current = false;
          }
        }}
      >
        <svg className="tree-lines" width={geo.w} height={geo.h} aria-hidden="true">
          {geo.paths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </svg>
        <div className="tree" ref={treeRef} style={cardW ? { '--card-w': `${cardW}px` } : undefined}>
          <ul>
            {forest.map((node) => (
              <TreeNode
                key={node.key}
                node={node}
                collapsed={collapsed}
                onToggle={onToggle}
                onSelect={onSelect}
                selectedId={selectedId}
                highlightId={highlightId}
              />
            ))}
          </ul>
        </div>
      </div>
      <div className="zoom-indicator">{Math.round(view.scale * 100)}%</div>
    </div>
  );
});

export default FamilyTree;
