import { Fragment, memo } from 'react';
import PersonCard from './PersonCard.jsx';
import { spouseLabel } from '../../utils/format.js';

function countDescendants(node) {
  return node.children.reduce((s, c) => s + 1 + countDescendants(c), 0);
}

/**
 * Một đơn vị gia đình: [người trong họ] = [vợ/chồng] (= [vợ/chồng 2]...), bên dưới là các con.
 * data-couple={node.key} để FamilyTree tìm vị trí khi vẽ đường nối.
 * Người trong họ luôn đứng đầu (thẻ đầu tiên) — mũi tên từ cha mẹ chỉ vào thẻ này.
 */
function TreeNode({ node, collapsed, onToggle, onSelect, selectedId, highlightId }) {
  const isCollapsed = collapsed.has(node.key);
  const hasChildren = node.children.length > 0;
  const cardProps = (p) => ({
    generation: node.generation,
    selected: selectedId === p.id,
    highlighted: highlightId === p.id,
    onClick: onSelect,
  });

  return (
    <li>
      <div className={`couple ${node.spouses.length ? 'with-spouse' : ''}`} data-couple={node.key}>
        <PersonCard
          person={node.person}
          isRef={node.isRef}
          note={node.parentLabel}
          badge={node.motherGroups && node.motherIndex ? node.motherIndex : null}
          badgeTitle={node.parentLabel}
          {...cardProps(node.person)}
        />
        {node.spouses.map((s, i) => {
          const label = spouseLabel(s.person, i, node.spouses.length);
          return (
            <Fragment key={s.person.id}>
              <span className="couple-link" aria-label={label} title={label} />
              <PersonCard
                person={s.person}
                isSpouse
                isRef={s.isRef}
                note={[node.spouses.length > 1 ? label : null, s.note].filter(Boolean).join(' · ') || null}
                badge={node.spouses.length > 1 ? i + 1 : null}
                badgeTitle={label}
                {...cardProps(s.person)}
              />
            </Fragment>
          );
        })}
        {hasChildren ? (
          <button
            type="button"
            className="toggle-btn"
            data-toggle-for={node.key}
            onClick={() => onToggle(node.key)}
            title={isCollapsed ? 'Hiện các đời sau' : 'Thu gọn nhánh'}
          >
            {isCollapsed ? `+${countDescendants(node)}` : '−'}
          </button>
        ) : null}
      </div>
      {hasChildren && !isCollapsed ? (
        <ul>
          {node.children.map((c) => (
            <MemoTreeNode
              key={c.key}
              node={c}
              collapsed={collapsed}
              onToggle={onToggle}
              onSelect={onSelect}
              selectedId={selectedId}
              highlightId={highlightId}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

const MemoTreeNode = memo(TreeNode);
export default MemoTreeNode;
