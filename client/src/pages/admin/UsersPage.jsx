import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ROLE_LABELS, useAuth } from '../../context/AuthContext.jsx';
import Modal from '../../components/Modal.jsx';

const ROLE_HELP = {
  admin: 'Toàn quyền: tài khoản, cài đặt, duyệt đề xuất, khôi phục, sao lưu',
  editor: 'Sửa trực tiếp thành viên, bài viết, sổ quỹ, sự kiện, tư liệu',
  member: 'Xem (kể cả khi riêng tư), xem sổ quỹ, gửi đề xuất thay đổi',
};

function UserForm({ initial, persons, onClose, onSaved }) {
  const [form, setForm] = useState({
    username: initial?.username || '',
    password: '',
    displayName: initial?.displayName || '',
    role: initial?.role || 'member',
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
      if (initial?.id) await api.updateUser(initial.id, form);
      else await api.createUser(form);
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
      title={initial?.id ? `Sửa tài khoản ${initial.username}` : 'Tạo tài khoản'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" form="user-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}
        <div className="grid-2">
          <div className="field">
            <label>Tên đăng nhập {initial?.id ? null : <span className="required">*</span>}</label>
            <input value={form.username} disabled={!!initial?.id} onChange={(e) => set('username', e.target.value)} autoFocus={!initial?.id} />
            {errors.username ? <div className="field-error">{errors.username}</div> : null}
          </div>
          <div className="field">
            <label>{initial?.id ? 'Mật khẩu mới (bỏ trống = giữ nguyên)' : 'Mật khẩu *'}</label>
            <input type="text" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} />
            {errors.password ? <div className="field-error">{errors.password}</div> : null}
          </div>
        </div>
        <div className="field">
          <label>Tên hiển thị</label>
          <input value={form.displayName} onChange={(e) => set('displayName', e.target.value)} placeholder="Vd: Bác Cường (chi trưởng)" />
        </div>
        <div className="field">
          <label>Vai trò</label>
          <select value={form.role} onChange={(e) => set('role', e.target.value)}>
            {Object.entries(ROLE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <div className="field-hint">{ROLE_HELP[form.role]}</div>
        </div>
        <div className="field">
          <label>Là ai trên phả đồ?</label>
          <select value={form.personId} onChange={(e) => set('personId', e.target.value)}>
            <option value="">— chưa gắn —</option>
            {persons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
                {p.birthYear ? ` (${p.birthYear})` : ''}
              </option>
            ))}
          </select>
          <div className="field-hint">Gắn tài khoản với người tương ứng trên phả đồ (không bắt buộc).</div>
        </div>
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [persons, setPersons] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.listUsers().then(setUsers).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    api.listPersons().then((l) => setPersons(l.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')))).catch(() => {});
  }, []);

  const remove = async (u) => {
    if (!window.confirm(`Xoá tài khoản "${u.username}"?`)) return;
    try {
      await api.deleteUser(u.id);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h2>Tài khoản & phân quyền</h2>
          <p className="muted">Tạo tài khoản cho người thân (kể cả người lớn tuổi không rành công nghệ) và giao quyền phù hợp.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
          + Tạo tài khoản
        </button>
      </div>
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="role-legend">
        {Object.entries(ROLE_HELP).map(([k, v]) => (
          <div key={k}>
            <span className={`role role-${k}`}>{ROLE_LABELS[k]}</span> {v}
          </div>
        ))}
      </div>

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Tên đăng nhập</th>
              <th>Tên hiển thị</th>
              <th>Vai trò</th>
              <th>Trên phả đồ</th>
              <th className="right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {users?.map((u) => (
              <tr key={u.id}>
                <td className="strong">
                  {u.username}
                  {u.id === me.id ? <span className="muted"> (bạn)</span> : null}
                </td>
                <td>{u.displayName || <span className="muted">—</span>}</td>
                <td>
                  <span className={`role role-${u.role}`}>{ROLE_LABELS[u.role]}</span>
                </td>
                <td>{u.personName || <span className="muted">—</span>}</td>
                <td className="right nowrap">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(u)}>
                    Sửa
                  </button>
                  {u.id !== me.id ? (
                    <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => remove(u)}>
                      Xoá
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing ? (
        <UserForm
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
