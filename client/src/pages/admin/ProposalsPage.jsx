import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import DiffTable from '../../components/DiffTable.jsx';
import { diffPerson, flattenDetail } from '../../utils/personFields.js';

const ACTION_LABELS = { create: 'Thêm thành viên', update: 'Sửa thông tin', delete: 'Xoá thành viên' };
const STATUS_LABELS = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };
const fmtTime = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('vi-VN') : '');

export default function ProposalsPage() {
  const { isAdmin, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState(null);
  const [persons, setPersons] = useState([]);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(location.state?.flash || '');
  const [busy, setBusy] = useState(null);

  const load = () => api.listProposals({ status }).then(setItems).catch((e) => setError(e.message));

  useEffect(() => {
    if (location.state?.flash) navigate(location.pathname, { replace: true, state: null });
    api.listPersons().then(setPersons).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setItems(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const names = useMemo(() => new Map(persons.map((p) => [p.id, p.fullName])), [persons]);
  const nameOf = (id) => names.get(Number(id)) || `#${id}`;

  const act = async (p, action) => {
    const note = action === 'reject' ? window.prompt('Lý do từ chối (không bắt buộc):') : '';
    if (note === null) return;
    setBusy(p.id);
    setError('');
    try {
      if (action === 'approve') await api.approveProposal(p.id, note);
      else if (action === 'reject') await api.rejectProposal(p.id, note);
      else await api.cancelProposal(p.id);
      setFlash(action === 'approve' ? 'Đã duyệt và áp dụng thay đổi' : action === 'reject' ? 'Đã từ chối đề xuất' : 'Đã huỷ đề xuất');
      load();
      api.listPersons().then(setPersons).catch(() => {});
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="container narrow">
      <div className="page-header">
        <div>
          <h2>{isAdmin ? 'Duyệt đề xuất thay đổi' : 'Đề xuất của tôi'}</h2>
          <p className="muted">
            {isAdmin
              ? 'Thành viên gửi đề xuất thêm/sửa/xoá; thay đổi chỉ được áp dụng khi quản trị viên duyệt.'
              : 'Theo dõi trạng thái các đề xuất bạn đã gửi.'}
          </p>
        </div>
      </div>

      {flash ? <div className="alert alert-success">{flash}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="tabs">
        {[['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['', 'Tất cả']].map(([k, v]) => (
          <button key={k} type="button" className={`tab ${status === k ? 'active' : ''}`} onClick={() => setStatus(k)}>
            {v}
          </button>
        ))}
      </div>

      {!items ? <div className="page-loading">Đang tải…</div> : null}
      {items && items.length === 0 ? <div className="card empty-card">Không có đề xuất nào.</div> : null}

      {items?.map((p) => {
        const targetName = p.payload?.fullName || p.current?.fullName || nameOf(p.personId);
        const rows =
          p.action === 'update'
            ? diffPerson(flattenDetail(p.current), p.payload || {})
            : p.action === 'create'
              ? diffPerson({}, p.payload || {})
              : [];
        return (
          <div key={p.id} className="card proposal">
            <div className="proposal-head">
              <div>
                <span className={`status status-${p.status}`}>{STATUS_LABELS[p.status]}</span>{' '}
                <strong>{ACTION_LABELS[p.action]}:</strong>{' '}
                {p.personId && p.current ? <Link to={`/?root=${p.personId}`}>{targetName}</Link> : targetName}
              </div>
              <small className="muted">
                #{p.id} · {p.username} · {fmtTime(p.createdAt)}
              </small>
            </div>
            {p.note ? <div className="proposal-note">💬 {p.note}</div> : null}
            {p.action === 'update' && !p.current ? <div className="alert alert-error">Thành viên này đã bị xoá.</div> : null}
            {p.action !== 'delete' ? <DiffTable rows={rows} nameOf={nameOf} beforeLabel="Hiện tại" afterLabel="Đề xuất" /> : null}
            {p.status !== 'pending' ? (
              <small className="muted">
                {STATUS_LABELS[p.status]} bởi {p.reviewedBy || '—'} lúc {fmtTime(p.reviewedAt)}
                {p.reviewNote ? ` — "${p.reviewNote}"` : ''}
              </small>
            ) : (
              <div className="btn-row">
                {isAdmin ? (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy === p.id} onClick={() => act(p, 'approve')}>
                      ✓ Duyệt
                    </button>
                    <button type="button" className="btn btn-danger-ghost btn-sm" disabled={busy === p.id} onClick={() => act(p, 'reject')}>
                      ✕ Từ chối
                    </button>
                  </>
                ) : null}
                {p.userId === user.id ? (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy === p.id} onClick={() => act(p, 'cancel')}>
                    Huỷ đề xuất
                  </button>
                ) : null}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
