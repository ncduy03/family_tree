import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import PageError from '../components/PrivateNotice.jsx';

export const POST_TABS = [
  ['news', '📢 Bảng tin', 'Thông báo họp họ, việc hiếu hỷ, tin tức dòng họ'],
  ['rule', '📜 Tộc ước', 'Quy ước chung của dòng họ'],
  ['teaching', '🎓 Gia huấn', 'Lời dạy của tổ tiên cho con cháu'],
  ['honor', '🏆 Bảng vàng', 'Vinh danh con cháu học giỏi, đỗ đạt, thành đạt'],
];

function PostForm({ initial, category, persons, onClose, onSaved }) {
  const [form, setForm] = useState({
    category: initial?.category || category,
    title: initial?.title || '',
    content: initial?.content || '',
    pinned: initial?.pinned || false,
    personId: initial?.personId || '',
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (initial?.id) await api.updatePost(initial.id, form);
      else await api.createPost(form);
      onSaved();
    } catch (err) {
      setError(err.message);
      setErrors(err.details || {});
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={initial?.id ? 'Sửa bài viết' : 'Đăng bài mới'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" form="post-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="post-form" onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}
        <div className="grid-2">
          <div className="field">
            <label>Chuyên mục</label>
            <select value={form.category} onChange={(e) => set('category', e.target.value)}>
              {POST_TABS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {form.category === 'honor' ? (
            <div className="field">
              <label>Người được vinh danh</label>
              <select value={form.personId} onChange={(e) => set('personId', e.target.value)}>
                <option value="">— không chọn —</option>
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        <div className="field">
          <label>
            Tiêu đề <span className="required">*</span>
          </label>
          <input value={form.title} onChange={(e) => set('title', e.target.value)} autoFocus />
          {errors.title ? <div className="field-error">{errors.title}</div> : null}
        </div>
        <div className="field">
          <label>Nội dung</label>
          <textarea rows={10} value={form.content} onChange={(e) => set('content', e.target.value)} />
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={form.pinned} onChange={(e) => set('pinned', e.target.checked)} /> Ghim lên đầu
        </label>
      </form>
    </Modal>
  );
}

export default function NewsPage() {
  const { canEdit } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = POST_TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'news';
  const [posts, setPosts] = useState(null);
  const [persons, setPersons] = useState([]);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = () => api.listPosts({ category: tab }).then(setPosts).catch(setError);

  useEffect(() => {
    setPosts(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (canEdit) api.listPersons().then((l) => setPersons(l.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')))).catch(() => {});
  }, [canEdit]);

  const remove = async (p) => {
    if (!window.confirm(`Xoá bài "${p.title}"?`)) return;
    await api.deletePost(p.id);
    load();
  };

  if (error) return <PageError error={error} />;
  const current = POST_TABS.find(([k]) => k === tab);

  return (
    <div className="container narrow">
      <div className="page-header">
        <div>
          <h2>{current[1]}</h2>
          <p className="muted">{current[2]}</p>
        </div>
        {canEdit ? (
          <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
            + Đăng bài
          </button>
        ) : null}
      </div>

      <div className="tabs">
        {POST_TABS.map(([k, label]) => (
          <button key={k} type="button" className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setParams({ tab: k })}>
            {label}
          </button>
        ))}
      </div>

      {!posts ? <div className="page-loading">Đang tải…</div> : null}
      {posts && posts.length === 0 ? <div className="card empty-card">Chưa có bài viết nào.</div> : null}

      <div className="post-list">
        {posts?.map((p) => (
          <article key={p.id} className={`card post ${tab === 'honor' ? 'post-honor' : ''}`}>
            <header className="post-header">
              <h3>
                {p.pinned ? <span title="Đã ghim">📌 </span> : null}
                {p.title}
              </h3>
              <div className="post-meta">
                {new Date(p.createdAt.replace(' ', 'T') + 'Z').toLocaleDateString('vi-VN')}
                {p.author ? ` · ${p.author}` : ''}
                {p.personName ? (
                  <>
                    {' · '}
                    <Link to={`/?root=${p.personId}`}>{p.personName}</Link>
                  </>
                ) : null}
              </div>
            </header>
            {p.content ? <div className="post-content">{p.content}</div> : null}
            {canEdit ? (
              <div className="btn-row">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(p)}>
                  Sửa
                </button>
                <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => remove(p)}>
                  Xoá
                </button>
              </div>
            ) : null}
          </article>
        ))}
      </div>

      {editing ? (
        <PostForm
          initial={editing.id ? editing : null}
          category={tab}
          persons={persons}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}
