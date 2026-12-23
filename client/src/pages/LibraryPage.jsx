import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, mediaUrl } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import PageError from '../components/PrivateNotice.jsx';

export const MEDIA_CATEGORIES = {
  portrait: 'Ảnh chân dung',
  document: 'Giấy tờ, bằng khen',
  decree: 'Sắc phong',
  genealogy: 'Gia phả Hán Nôm',
  tomb: 'Văn bia, mộ phần',
  other: 'Khác',
};

function MediaForm({ initial, persons, onClose, onSaved }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [form, setForm] = useState({
    title: initial?.title || '',
    description: initial?.description || '',
    category: initial?.category || 'other',
    personId: initial?.personId || '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!initial?.id && !file) return setError('Hãy chọn file ảnh hoặc PDF');
    setSaving(true);
    try {
      if (initial?.id) await api.updateMedia(initial.id, form);
      else await api.uploadMedia(file, { ...form, title: form.title || file.name.replace(/\.[^.]+$/, '') });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={initial?.id ? 'Sửa thông tin tư liệu' : 'Tải lên tư liệu'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" form="media-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="media-form" onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}
        {!initial?.id ? (
          <div className="field">
            <label>File (ảnh JPG/PNG/WEBP hoặc PDF)</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <div className="field-hint">Trên điện thoại có thể chọn ảnh có sẵn hoặc chụp trực tiếp. Tối đa 15MB.</div>
          </div>
        ) : null}
        <div className="field">
          <label>Tiêu đề</label>
          <input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Vd: Sắc phong năm Tự Đức thứ 5" />
        </div>
        <div className="grid-2">
          <div className="field">
            <label>Loại tư liệu</label>
            <select value={form.category} onChange={(e) => set('category', e.target.value)}>
              {Object.entries(MEDIA_CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Gắn với thành viên</label>
            <select value={form.personId} onChange={(e) => set('personId', e.target.value)}>
              <option value="">— không —</option>
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Mô tả</label>
          <textarea rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

export default function LibraryPage() {
  const { canEdit } = useAuth();
  const [items, setItems] = useState(null);
  const [persons, setPersons] = useState([]);
  const [category, setCategory] = useState('');
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);

  const load = () => api.listMedia({ category }).then(setItems).catch(setError);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  useEffect(() => {
    if (canEdit) api.listPersons().then((l) => setPersons(l.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')))).catch(() => {});
  }, [canEdit]);

  const remove = async (m) => {
    if (!window.confirm(`Xoá tư liệu "${m.title || m.id}"? File sẽ bị xoá vĩnh viễn.`)) return;
    await api.deleteMedia(m.id);
    setViewing(null);
    load();
  };

  if (error) return <PageError error={error} />;

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h2>Thư viện tư liệu</h2>
          <p className="muted">Ảnh xưa, sắc phong, bằng khen, gia phả chữ Hán Nôm, văn bia…</p>
        </div>
        {canEdit ? (
          <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
            ⬆ Tải lên
          </button>
        ) : null}
      </div>

      <div className="tabs">
        <button type="button" className={`tab ${!category ? 'active' : ''}`} onClick={() => setCategory('')}>
          Tất cả
        </button>
        {Object.entries(MEDIA_CATEGORIES).map(([k, v]) => (
          <button key={k} type="button" className={`tab ${category === k ? 'active' : ''}`} onClick={() => setCategory(k)}>
            {v}
          </button>
        ))}
      </div>

      {!items ? <div className="page-loading">Đang tải…</div> : null}
      {items && items.length === 0 ? <div className="card empty-card">Chưa có tư liệu nào.</div> : null}

      <div className="gallery">
        {items?.map((m) => (
          <button key={m.id} type="button" className="card gallery-item" onClick={() => setViewing(m)}>
            {m.mimeType.startsWith('image/') ? (
              <img src={mediaUrl(m.id)} alt={m.title || ''} loading="lazy" />
            ) : (
              <div className="gallery-pdf">📄 PDF</div>
            )}
            <div className="gallery-caption">
              <strong>{m.title || 'Không tiêu đề'}</strong>
              <small>
                {MEDIA_CATEGORIES[m.category]}
                {m.personName ? ` · ${m.personName}` : ''}
              </small>
            </div>
          </button>
        ))}
      </div>

      {viewing ? (
        <Modal
          title={viewing.title || 'Tư liệu'}
          onClose={() => setViewing(null)}
          wide
          footer={
            <>
              <a className="btn btn-ghost" href={mediaUrl(viewing.id)} target="_blank" rel="noreferrer">
                Mở bản gốc
              </a>
              {canEdit ? (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setEditing(viewing);
                      setViewing(null);
                    }}
                  >
                    Sửa
                  </button>
                  <button type="button" className="btn btn-danger-ghost" onClick={() => remove(viewing)}>
                    Xoá
                  </button>
                </>
              ) : null}
            </>
          }
        >
          {viewing.mimeType.startsWith('image/') ? (
            <img className="media-preview" src={mediaUrl(viewing.id)} alt={viewing.title || ''} />
          ) : (
            <iframe className="media-preview pdf" src={mediaUrl(viewing.id)} title={viewing.title || 'PDF'} />
          )}
          <p className="muted">
            {MEDIA_CATEGORIES[viewing.category]}
            {viewing.personName ? (
              <>
                {' · '}
                <Link to={`/?root=${viewing.personId}`}>{viewing.personName}</Link>
              </>
            ) : null}
          </p>
          {viewing.description ? <p className="notes">{viewing.description}</p> : null}
        </Modal>
      ) : null}

      {editing ? (
        <MediaForm
          initial={editing.id ? editing : null}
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
