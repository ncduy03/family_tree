import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';

export default function SettingsPage() {
  const { settings, setSettings } = useAuth();
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings && !form) setForm(settings);
  }, [settings, form]);

  if (!form) return <div className="page-loading">Đang tải…</div>;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      const saved = await api.updateSettings(form);
      setSettings(saved);
      setForm(saved);
      setMsg('Đã lưu cài đặt');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container narrow">
      <div className="page-header">
        <h2>Cài đặt dòng họ</h2>
      </div>
      {msg ? <div className="alert alert-success">{msg}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <form className="card form" onSubmit={submit}>
        <h3 className="form-section">Thông tin chung</h3>
        <div className="grid-2">
          <div className="field">
            <label>Tên dòng họ</label>
            <input value={form.clanName} onChange={(e) => set('clanName', e.target.value)} placeholder="Vd: Họ Nguyễn Văn" />
          </div>
          <div className="field">
            <label>Nguyên quán</label>
            <input value={form.origin} onChange={(e) => set('origin', e.target.value)} placeholder="Vd: Làng X, huyện Y, tỉnh Z" />
          </div>
        </div>
        <div className="field">
          <label>Lời giới thiệu / phả ký</label>
          <textarea rows={6} value={form.intro} onChange={(e) => set('intro', e.target.value)} placeholder="Nguồn gốc dòng họ, quá trình di cư, nhà thờ họ…" />
          <div className="field-hint">Hiển thị ở đầu sách gia phả khi in.</div>
        </div>

        <h3 className="form-section">Quyền riêng tư</h3>
        <div className="radio-group">
          <label className={`radio-card ${form.visibility === 'public' ? 'active' : ''}`}>
            <input type="radio" name="visibility" checked={form.visibility === 'public'} onChange={() => set('visibility', 'public')} />
            <div>
              <strong>🌐 Công khai</strong>
              <p className="muted">Ai có đường link đều xem được phả đồ, lịch giỗ, bảng tin, tư liệu. Gửi link qua Zalo, Messenger cho người thân.</p>
            </div>
          </label>
          <label className={`radio-card ${form.visibility === 'private' ? 'active' : ''}`}>
            <input type="radio" name="visibility" checked={form.visibility === 'private'} onChange={() => set('visibility', 'private')} />
            <div>
              <strong>🔒 Riêng tư</strong>
              <p className="muted">Chỉ người có tài khoản (do quản trị tạo) mới xem được.</p>
            </div>
          </label>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={form.hideLivingDetails} onChange={(e) => set('hideLivingDetails', e.target.checked)} />
          Che thông tin người còn sống với khách chưa đăng nhập (chỉ hiện năm sinh, ẩn ngày/tháng sinh và ghi chú)
        </label>
        <p className="field-hint">Số điện thoại và email luôn bị ẩn với người chưa đăng nhập. Sổ quỹ chỉ người đăng nhập mới xem được.</p>

        <div className="form-actions">
          <span />
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu cài đặt'}
          </button>
        </div>
      </form>
    </div>
  );
}
