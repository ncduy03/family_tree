import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import PageError from '../components/PrivateNotice.jsx';

const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')} đ`;
const todayStr = () => new Date().toISOString().slice(0, 10);

function FundForm({ initial, onClose, onSaved }) {
  const [form, setForm] = useState({
    type: initial?.type || 'income',
    amount: initial?.amount ?? '',
    date: initial?.date || todayStr(),
    party: initial?.party || '',
    description: initial?.description || '',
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
      const body = { ...form, amount: String(form.amount).replace(/[.,\s]/g, '') };
      if (initial?.id) await api.updateFund(initial.id, body);
      else await api.createFund(body);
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
      title={initial?.id ? 'Sửa khoản thu/chi' : 'Ghi khoản thu/chi'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" form="fund-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="fund-form" onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}
        <div className="segmented">
          <button type="button" className={form.type === 'income' ? 'active income' : ''} onClick={() => set('type', 'income')}>
            ＋ Thu (đóng góp, công đức)
          </button>
          <button type="button" className={form.type === 'expense' ? 'active expense' : ''} onClick={() => set('type', 'expense')}>
            － Chi
          </button>
        </div>
        <div className="grid-2">
          <div className="field">
            <label>
              Số tiền (VNĐ) <span className="required">*</span>
            </label>
            <input inputMode="numeric" value={form.amount} onChange={(e) => set('amount', e.target.value)} placeholder="500000" autoFocus />
            {errors.amount ? <div className="field-error">{errors.amount}</div> : null}
          </div>
          <div className="field">
            <label>
              Ngày <span className="required">*</span>
            </label>
            <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
            {errors.date ? <div className="field-error">{errors.date}</div> : null}
          </div>
        </div>
        <div className="field">
          <label>{form.type === 'income' ? 'Người đóng góp' : 'Người nhận / chi cho'}</label>
          <input value={form.party} onChange={(e) => set('party', e.target.value)} />
        </div>
        <div className="field">
          <label>Nội dung</label>
          <textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Vd: Công đức xây nhà thờ họ" />
        </div>
      </form>
    </Modal>
  );
}

export default function FundPage() {
  const { canEdit } = useAuth();
  const [year, setYear] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = () => api.listFund({ year }).then(setResult).catch(setError);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const remove = async (t) => {
    if (!window.confirm(`Xoá khoản ${t.type === 'income' ? 'thu' : 'chi'} ${vnd(t.amount)}?`)) return;
    await api.deleteFund(t.id);
    load();
  };

  if (error) return <PageError error={error} />;
  if (!result) return <div className="page-loading">Đang tải…</div>;

  const { items, totals } = result;
  const yearIncome = items.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const yearExpense = items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const currentYear = new Date().getFullYear();

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h2>Sổ quỹ dòng họ</h2>
          <p className="muted">Công khai minh bạch các khoản đóng góp, công đức và chi tiêu.</p>
        </div>
        {canEdit ? (
          <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
            + Ghi thu/chi
          </button>
        ) : null}
      </div>

      <div className="stat-row">
        <div className="card stat">
          <div className="stat-label">Tổng thu</div>
          <div className="stat-value income">{vnd(totals.income)}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Tổng chi</div>
          <div className="stat-value expense">{vnd(totals.expense)}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Tồn quỹ</div>
          <div className="stat-value">{vnd(totals.balance)}</div>
        </div>
      </div>

      <div className="filters">
        <select value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">Tất cả các năm</option>
          {Array.from({ length: 10 }, (_, i) => currentYear - i).map((y) => (
            <option key={y} value={y}>
              Năm {y}
            </option>
          ))}
        </select>
        {year ? (
          <span className="muted filter-summary">
            Năm {year}: thu {vnd(yearIncome)} · chi {vnd(yearExpense)}
          </span>
        ) : null}
      </div>

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Nội dung</th>
              <th>Người nộp / nhận</th>
              <th className="right">Thu</th>
              <th className="right">Chi</th>
              {canEdit ? <th className="right">Thao tác</th> : null}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} className="center muted">
                  Chưa có khoản thu/chi nào.
                </td>
              </tr>
            ) : null}
            {items.map((t) => (
              <tr key={t.id}>
                <td className="nowrap">{t.date.split('-').reverse().join('/')}</td>
                <td>{t.description || <span className="muted">—</span>}</td>
                <td>{t.party || <span className="muted">—</span>}</td>
                <td className="right income">{t.type === 'income' ? vnd(t.amount) : ''}</td>
                <td className="right expense">{t.type === 'expense' ? vnd(t.amount) : ''}</td>
                {canEdit ? (
                  <td className="right nowrap">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(t)}>
                      Sửa
                    </button>
                    <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => remove(t)}>
                      Xoá
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing ? (
        <FundForm
          initial={editing.id ? editing : null}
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
