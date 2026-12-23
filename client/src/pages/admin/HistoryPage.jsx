import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import DiffTable from '../../components/DiffTable.jsx';
import { diffPerson, flattenSnapshot } from '../../utils/personFields.js';

const ACTION_LABELS = { create: 'Thêm', update: 'Sửa', delete: 'Xoá', restore: 'Khôi phục', import: 'Nhập dữ liệu' };
const ENTITY_LABELS = {
  person: 'Thành viên',
  post: 'Bài viết',
  fund: 'Sổ quỹ',
  event: 'Sự kiện',
  media: 'Tư liệu',
  user: 'Tài khoản',
  settings: 'Cài đặt',
  backup: 'Sao lưu',
};
const PAGE = 30;
const fmtTime = (s) => new Date(s.replace(' ', 'T') + 'Z').toLocaleString('vi-VN');

export default function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const entityType = params.get('entityType') || '';
  const entityId = params.get('entityId') || '';
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState(null);
  const [persons, setPersons] = useState([]);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');

  const load = () =>
    api
      .listAudit({ entityType, entityId, limit: PAGE, offset })
      .then(setResult)
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityType, entityId, offset]);

  useEffect(() => {
    api.listPersons().then(setPersons).catch(() => {});
  }, []);

  const names = useMemo(() => new Map(persons.map((p) => [p.id, p.fullName])), [persons]);
  const nameOf = (id) => names.get(Number(id)) || `#${id} (đã xoá)`;

  const restore = async (log) => {
    const msg =
      log.action === 'create'
        ? `Huỷ thao tác thêm: sẽ XOÁ thành viên #${log.entityId}. Tiếp tục?`
        : `Khôi phục thành viên về trạng thái TRƯỚC thao tác "${ACTION_LABELS[log.action]}" (nhật ký #${log.id})?`;
    if (!window.confirm(msg)) return;
    setError('');
    try {
      await api.restoreAudit(log.id);
      setFlash('Đã khôi phục. Thao tác khôi phục cũng được ghi vào nhật ký.');
      setOffset(0);
      load();
      api.listPersons().then(setPersons).catch(() => {});
    } catch (e) {
      setError(e.message);
    }
  };

  const setFilter = (type) => {
    setOffset(0);
    setParams(type ? { entityType: type } : {});
  };

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h2>Nhật ký thay đổi</h2>
          <p className="muted">Mọi lần thêm/sửa/xoá đều được ghi lại. Thông tin thành viên có thể khôi phục về trạng thái trước đó.</p>
        </div>
      </div>
      {flash ? <div className="alert alert-success">{flash}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="tabs">
        <button type="button" className={`tab ${!entityType ? 'active' : ''}`} onClick={() => setFilter('')}>
          Tất cả
        </button>
        {Object.entries(ENTITY_LABELS).map(([k, v]) => (
          <button key={k} type="button" className={`tab ${entityType === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
            {v}
          </button>
        ))}
      </div>
      {entityId ? (
        <div className="alert alert-info">
          Đang xem lịch sử của {nameOf(entityId)}.{' '}
          <button type="button" className="link-btn" onClick={() => setFilter(entityType)}>
            Xem tất cả
          </button>
        </div>
      ) : null}

      {!result ? <div className="page-loading">Đang tải…</div> : null}
      {result && result.items.length === 0 ? <div className="card empty-card">Chưa có nhật ký.</div> : null}

      <div className="card table-wrap">
        {result?.items.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Người thực hiện</th>
                <th>Loại</th>
                <th>Nội dung</th>
                <th className="right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((log) => {
                const isPerson = log.entityType === 'person';
                const expanded = open === log.id;
                return [
                  <tr key={log.id}>
                    <td className="nowrap">{fmtTime(log.createdAt)}</td>
                    <td>{log.username}</td>
                    <td className="nowrap">
                      <span className={`chip-mini action-${log.action}`}>{ACTION_LABELS[log.action] || log.action}</span>{' '}
                      {ENTITY_LABELS[log.entityType] || log.entityType}
                    </td>
                    <td>{log.summary}</td>
                    <td className="right nowrap">
                      {isPerson && (log.before || log.after) ? (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(expanded ? null : log.id)}>
                          {expanded ? 'Ẩn' : 'Chi tiết'}
                        </button>
                      ) : null}
                      {isPerson && (log.before || log.action === 'create') ? (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => restore(log)}>
                          ↺ Khôi phục
                        </button>
                      ) : null}
                      {isPerson && log.entityId ? (
                        <button type="button" className="btn btn-ghost btn-sm" title="Lịch sử người này" onClick={() => setParams({ entityType: 'person', entityId: String(log.entityId) })}>
                          🕘
                        </button>
                      ) : null}
                    </td>
                  </tr>,
                  expanded ? (
                    <tr key={`${log.id}-d`} className="detail-row">
                      <td colSpan={5}>
                        <DiffTable rows={diffPerson(flattenSnapshot(log.before), flattenSnapshot(log.after))} nameOf={nameOf} />
                      </td>
                    </tr>
                  ) : null,
                ];
              })}
            </tbody>
          </table>
        ) : null}
      </div>

      {result && result.total > PAGE ? (
        <div className="pagination">
          <button type="button" className="btn btn-ghost btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            ‹ Mới hơn
          </button>
          <span>
            {offset + 1}–{Math.min(offset + PAGE, result.total)} / {result.total}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={offset + PAGE >= result.total} onClick={() => setOffset(offset + PAGE)}>
            Cũ hơn ›
          </button>
        </div>
      ) : null}
    </div>
  );
}
