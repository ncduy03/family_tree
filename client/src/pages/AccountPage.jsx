import { useState } from 'react';
import { api } from '../api/client.js';
import { ROLE_LABELS, useAuth } from '../context/AuthContext.jsx';

export default function AccountPage() {
  const { user } = useAuth();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const changePw = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    if (pw.newPassword !== pw.confirm) return setError('Mật khẩu nhập lại không khớp');
    try {
      await api.changePassword(pw.currentPassword, pw.newPassword);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      setMsg('Đã đổi mật khẩu');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="container narrow">
      <div className="page-header">
        <div>
          <h2>Tài khoản của tôi</h2>
          <p className="muted">
            {user.displayName || user.username} · {ROLE_LABELS[user.role]}
          </p>
        </div>
      </div>
      {msg ? <div className="alert alert-success">{msg}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="card form">
        <h3 className="form-section">Đổi mật khẩu</h3>
        <form onSubmit={changePw}>
          <div className="field">
            <label>Mật khẩu hiện tại</label>
            <input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Mật khẩu mới (tối thiểu 6 ký tự)</label>
              <input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
            </div>
            <div className="field">
              <label>Nhập lại mật khẩu mới</label>
              <input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            </div>
          </div>
          <button className="btn btn-primary">Đổi mật khẩu</button>
        </form>
      </div>
    </div>
  );
}
