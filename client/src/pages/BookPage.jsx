import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageError from '../components/PrivateNotice.jsx';
import { FEATURES } from '../config/features.js';
import { buildForest, buildIndex, comparePersons } from '../components/FamilyTree/buildTree.js';
import { GENDER_LABELS, formatBirth, formatDeath, spouseLabel } from '../utils/format.js';
import { getDeathLunar, lunarDateText } from '../utils/memorial.js';

/**
 * Sách gia phả để in / lưu PDF (trình duyệt: In -> "Lưu dưới dạng PDF").
 * Thứ tự: duyệt cây theo từng đời; trong mỗi đời, người theo thứ tự nhánh.
 */
export default function BookPage() {
  const { settings } = useAuth();
  const [data, setData] = useState(null);
  const [posts, setPosts] = useState([]);
  const [error, setError] = useState(null);
  const [withRules, setWithRules] = useState(true);

  useEffect(() => {
    Promise.all([api.getTree(), api.listPosts().catch(() => [])])
      .then(([t, p]) => {
        setData(t);
        setPosts(p);
      })
      .catch(setError);
  }, []);

  const { generations, index, numbering } = useMemo(() => {
    if (!data) return { generations: [], index: null, numbering: new Map() };
    const idx = buildIndex(data);
    const forest = buildForest(data);
    const gens = [];
    const seen = new Set();
    // Duyệt theo chiều rộng để gom theo đời, giữ thứ tự nhánh
    let level = forest.filter((n) => !n.isRef);
    while (level.length) {
      const people = [];
      const next = [];
      for (const n of level) {
        if (n.isRef || seen.has(n.person.id)) continue;
        seen.add(n.person.id);
        people.push(n);
        next.push(...n.children);
      }
      if (people.length) gens.push(people);
      level = next;
    }
    const num = new Map();
    gens.forEach((g, gi) => g.forEach((n, i) => num.set(n.person.id, `${gi + 1}.${i + 1}`)));
    return { generations: gens, index: idx, numbering: num };
  }, [data]);

  if (error) return <PageError error={error} />;
  if (!data) return <div className="page-loading">Đang tải…</div>;

  const rules = posts.filter((p) => p.category === 'rule' || p.category === 'teaching');
  const ref =(id) => (numbering.get(id) ? ` [${numbering.get(id)}]` : '');

  return (
    <div className="book-page">
      <div className="book-toolbar no-print">
        {FEATURES.news ? (
          <label className="checkbox">
            <input type="checkbox" checked={withRules} onChange={(e) => setWithRules(e.target.checked)} /> Kèm tộc ước, gia huấn
          </label>
        ) : null}
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          🖨 In / Lưu PDF
        </button>
        <span className="muted">Mẹo: trong hộp thoại in, chọn “Lưu dưới dạng PDF” để xuất file.</span>
      </div>

      <div className="book">
        <section className="book-cover">
          <div className="book-cover-top">❖ ❖ ❖</div>
          <h1>GIA PHẢ</h1>
          <h2>{(settings?.clanName || '').toUpperCase()}</h2>
          {settings?.origin ? <p>Nguyên quán: {settings.origin}</p> : null}
          <p className="book-cover-date">Lập ngày {new Date().toLocaleDateString('vi-VN')}</p>
          <p>
            Gồm {data.persons.length} người · {generations.length} đời
          </p>
        </section>

        {settings?.intro ? (
          <section className="book-section">
            <h2>Lời mở đầu</h2>
            <div className="book-text">{settings.intro}</div>
          </section>
        ) : null}

        {FEATURES.news && withRules && rules.length ? (
          <section className="book-section">
            <h2>Tộc ước & Gia huấn</h2>
            {rules.map((r) => (
              <div key={r.id} className="book-rule">
                <h3>{r.title}</h3>
                <div className="book-text">{r.content}</div>
              </div>
            ))}
          </section>
        ) : null}

        {generations.map((gen, gi) => (
          <section key={gi} className="book-section book-generation">
            <h2>Đời thứ {gi + 1}</h2>
            {gen.map((n) => {
              const p = n.person;
              const parents = index.parentsOf(p.id).map((id) => index.byId.get(id)).filter(Boolean);
              const kids = index.childrenOf(p.id).map((id) => index.byId.get(id)).filter(Boolean).sort(comparePersons);
              const gio = getDeathLunar(p);
              return (
                <article key={p.id} className="book-person">
                  <h3>
                    <span className="book-num">{numbering.get(p.id)}</span> {p.fullName}
                    {p.hanNomName ? <span className="han-nom"> {p.hanNomName}</span> : null}
                  </h3>
                  <ul className="book-facts">
                    {p.aliasName ? <li>Tên húy / thường gọi: {p.aliasName}</li> : null}
                    {p.courtesyName ? <li>Tên tự: {p.courtesyName}</li> : null}
                    {p.posthumousName ? <li>Thụy hiệu: {p.posthumousName}</li> : null}
                    {p.gender ? <li>Giới tính: {GENDER_LABELS[p.gender]}</li> : null}
                    {parents.length ? <li>Con của: {parents.map((x) => x.fullName + ref(x.id)).join(' và ')}</li> : null}
                    <li>Sinh: {formatBirth(p) || 'không rõ'}</li>
                    {p.isDeceased ? <li>Mất: {formatDeath(p) || 'không rõ'}</li> : null}
                    {gio ? <li>Ngày giỗ: {lunarDateText(gio.day, gio.month, gio.leap)}</li> : null}
                    {p.burialPlace ? <li>An táng: {p.burialPlace}</li> : null}
                    {p.hometown ? <li>Quê quán: {p.hometown}</li> : null}
                    {p.occupation ? <li>Nghề nghiệp: {p.occupation}</li> : null}
                    {n.spouses.length ? (
                      <li>
                        {n.spouses
                          .map(({ person: s, note }, i) => {
                            const bits = [s.fullName, s.birthYear && `sinh ${s.birthYear}`, s.isDeceased && `mất ${s.deathYear || '?'}`, s.hometown && `quê ${s.hometown}`, note];
                            return `${spouseLabel(s, i, n.spouses.length)}: ${bits.filter(Boolean).join(', ')}`;
                          })
                          .join('; ')}
                      </li>
                    ) : null}
                    {kids.length ? <li>Con: {kids.map((k) => k.fullName + ref(k.id)).join(', ')}</li> : null}
                  </ul>
                  {p.notes ? <div className="book-text">{p.notes}</div> : null}
                </article>
              );
            })}
          </section>
        ))}
        <p className="book-footer muted">Vợ/chồng (dâu, rể) được ghi kèm trong mục của người trong họ. Số [đời.thứ tự] dùng để tra cứu.</p>
      </div>
    </div>
  );
}
