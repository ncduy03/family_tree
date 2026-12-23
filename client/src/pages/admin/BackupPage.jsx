import { useRef, useState } from 'react';
import { api } from '../../api/client.js';

export default function BackupPage() {
  const fileRef = useRef(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const doExport = async () => {
    setError('');
    setMessage('');
    try {
      const data = await api.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gia-pha-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage(`Đã tải xuống bản sao lưu gồm ${data.persons.length} thành viên.`);
    } catch (e) {
      setError(e.message);
    }
  };

  const doImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      setError('File không phải JSON hợp lệ');
      return;
    }
    const n = Array.isArray(data.persons) ? data.persons.length : 0;
    if (!window.confirm(`Khôi phục từ "${file.name}" (${n} thành viên)?\n\nTOÀN BỘ dữ liệu hiện tại sẽ bị thay thế. Nên xuất bản sao lưu trước.`)) {
      return;
    }
    setBusy(true);
    try {
      const r = await api.importData(data);
      setMessage(`Khôi phục thành công: ${r.persons} thành viên, ${r.marriages} cặp vợ chồng, ${r.parentChild} liên kết cha mẹ - con.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container narrow">
      <div className="page-header">
        <h2>Sao lưu & khôi phục</h2>
      </div>
      {message ? <div className="alert alert-success">{message}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="card form">
        <h3 className="form-section">Xuất dữ liệu</h3>
        <p className="muted">
          Tải toàn bộ thành viên, quan hệ, bảng tin, sổ quỹ, sự kiện và cài đặt về máy dưới dạng file JSON. Nên làm định kỳ.
          <br />
          Lưu ý: file JSON <strong>không gồm</strong> ảnh/tư liệu và tài khoản — hãy sao lưu thêm thư mục <code>server/uploads</code> và file{' '}
          <code>server/data/family_tree.db</code>.
        </p>
        <button type="button" className="btn btn-primary" onClick={doExport}>
          ⬇ Tải bản sao lưu
        </button>

        <h3 className="form-section">Khôi phục dữ liệu</h3>
        <p className="muted">
          Chọn file JSON đã xuất trước đó. <strong>Dữ liệu hiện tại sẽ bị thay thế hoàn toàn.</strong>
        </p>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? 'Đang khôi phục…' : '⬆ Chọn file để khôi phục'}
        </button>
      </div>
    </div>
  );
}
