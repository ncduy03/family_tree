import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import PrayerModal from '../components/PrayerModal.jsx';
import PageError from '../components/PrivateNotice.jsx';
import { canChiYear, solarToLunar, WEEKDAYS } from '../utils/lunar.js';
import { countdownLabel, lunarDateText, nextBirthday, nextEventOccurrence, nextMemorial } from '../utils/memorial.js';

const EVENT_TYPE_LABELS = { gio_to: 'Giỗ tổ', hop_ho: 'Họp họ', tao_mo: 'Tảo mộ', other: 'Sự kiện khác' };
const EMPTY_EVENT = { title: '', eventType: 'gio_to', calendar: 'lunar', day: '', month: '', year: '', location: '', assignee: '', description: '' };

function EventForm({ initial, onClose, onSaved }) {
  const [form, setForm] = useState(initial ? { ...EMPTY_EVENT, ...initial, year: initial.year ?? '' } : EMPTY_EVENT);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (initial?.id) await api.updateEvent(initial.id, form);
      else await api.createEvent(form);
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
      title={initial?.id ? 'Sửa sự kiện' : 'Thêm sự kiện dòng họ'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" form="event-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="event-form" onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}
        <div className="field">
          <label>
            Tên sự kiện <span className="required">*</span>
          </label>
          <input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Vd: Giỗ tổ dòng họ" autoFocus />
          {errors.title ? <div className="field-error">{errors.title}</div> : null}
        </div>
        <div className="grid-2">
          <div className="field">
            <label>Loại</label>
            <select value={form.eventType} onChange={(e) => set('eventType', e.target.value)}>
              {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Theo lịch</label>
            <select value={form.calendar} onChange={(e) => set('calendar', e.target.value)}>
              <option value="lunar">Âm lịch</option>
              <option value="solar">Dương lịch</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label>
            Ngày / Tháng <span className="required">*</span> / Năm (bỏ trống năm = lặp lại hằng năm)
          </label>
          <div className="date-row">
            <input type="number" min="1" max="31" placeholder="Ngày" value={form.day} onChange={(e) => set('day', e.target.value)} />
            <span>/</span>
            <input type="number" min="1" max="12" placeholder="Tháng" value={form.month} onChange={(e) => set('month', e.target.value)} />
            <span>/</span>
            <input type="number" className="year" placeholder="Năm" value={form.year} onChange={(e) => set('year', e.target.value)} />
          </div>
          {['day', 'month', 'year'].map((k) => (errors[k] ? <div key={k} className="field-error">{errors[k]}</div> : null))}
        </div>
        <div className="grid-2">
          <div className="field">
            <label>Địa điểm</label>
            <input value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Nhà thờ họ…" />
          </div>
          <div className="field">
            <label>Người / chi phụ trách</label>
            <input value={form.assignee} onChange={(e) => set('assignee', e.target.value)} placeholder="Vd: Chi trưởng (năm nay)" />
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

export default function EventsPage() {
  const { canEdit } = useAuth();
  const [tree, setTree] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [range, setRange] = useState(365);
  const [editing, setEditing] = useState(null); // null | {} | event
  const [prayer, setPrayer] = useState(null);

  const load = () =>
    Promise.all([api.getTree(), api.listEvents()])
      .then(([t, ev]) => {
        setTree(t);
        setEvents(ev);
      })
      .catch(setError);

  useEffect(() => {
    load();
  }, []);

  const today = new Date();
  const lunarToday = solarToLunar(today.getDate(), today.getMonth() + 1, today.getFullYear());

  const items = useMemo(() => {
    if (!tree) return [];
    const list = [];
    for (const p of tree.persons) {
      const m = nextMemorial(p, today);
      if (m) list.push(m);
      const b = nextBirthday(p, today);
      if (b) list.push(b);
    }
    for (const ev of events) {
      const o = nextEventOccurrence(ev, today);
      if (o && o.daysLeft >= 0) list.push(o);
    }
    return list
      .filter((i) => i.daysLeft <= range)
      .filter((i) => filter === 'all' || (filter === 'gio' ? i.kind === 'gio' : filter === 'event' ? i.kind === 'event' : i.kind === 'birthday'))
      .sort((a, b) => a.date - b.date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree, events, filter, range]);

  const missingGio = useMemo(
    () => (tree ? tree.persons.filter((p) => p.isDeceased && !nextMemorial(p)).length : 0),
    [tree],
  );

  const remove = async (ev) => {
    if (!window.confirm(`Xoá sự kiện "${ev.title}"?`)) return;
    await api.deleteEvent(ev.id);
    load();
  };

  if (error) return <PageError error={error} />;
  if (!tree) return <div className="page-loading">Đang tải…</div>;

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h2>Lịch giỗ & sự kiện</h2>
          <p className="muted">
            Hôm nay: {WEEKDAYS[today.getDay()]}, {today.toLocaleDateString('vi-VN')} — ngày {lunarToday.day} tháng {lunarToday.month}
            {lunarToday.leap ? ' nhuận' : ''} năm {canChiYear(lunarToday.year)}
          </p>
        </div>
        {canEdit ? (
          <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
            + Thêm sự kiện
          </button>
        ) : null}
      </div>

      <div className="tabs">
        {[
          ['all', 'Tất cả'],
          ['gio', '🕯 Ngày giỗ'],
          ['event', '🏯 Sự kiện họ'],
          ['birthday', '🎂 Sinh nhật'],
        ].map(([k, v]) => (
          <button key={k} type="button" className={`tab ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
            {v}
          </button>
        ))}
        <select className="select-sm tabs-right" value={range} onChange={(e) => setRange(Number(e.target.value))}>
          <option value={30}>30 ngày tới</option>
          <option value={90}>3 tháng tới</option>
          <option value={365}>12 tháng tới</option>
        </select>
      </div>

      {canEdit && missingGio ? (
        <div className="alert alert-info">
          Có {missingGio} người đã mất chưa có ngày giỗ (cần ngày giỗ âm lịch, hoặc đủ ngày/tháng/năm mất dương lịch).{' '}
          <Link to="/admin">Cập nhật</Link>
        </div>
      ) : null}

      {items.length === 0 ? <div className="card empty-card">Không có sự kiện nào trong khoảng thời gian này.</div> : null}

      <div className="event-list">
        {items.map((it) => {
          const key = `${it.kind}-${it.person?.id ?? it.event.id}`;
          return (
            <div key={key} className={`card event-item kind-${it.kind} ${it.daysLeft <= 7 ? 'soon' : ''}`}>
              <div className="event-date">
                <div className="event-day">{it.date.getDate()}</div>
                <div className="event-month">Th{it.date.getMonth() + 1}/{it.date.getFullYear()}</div>
                <div className="event-weekday">{WEEKDAYS[it.date.getDay()]}</div>
              </div>
              <div className="event-body">
                {it.kind === 'gio' ? (
                  <>
                    <div className="event-title">
                      🕯 Giỗ {it.person.gender === 'female' ? 'bà' : it.person.gender === 'male' ? 'ông' : ''} {it.person.fullName}
                      {it.anniversary ? <span className="muted"> · lần thứ {it.anniversary}</span> : null}
                    </div>
                    <div className="event-meta">
                      {lunarDateText(it.lunar.day, it.lunar.month, it.lunar.leap)}
                      {it.person.memorialHost ? ` · Người lo giỗ: ${it.person.memorialHost}` : ''}
                    </div>
                  </>
                ) : it.kind === 'birthday' ? (
                  <>
                    <div className="event-title">🎂 Sinh nhật {it.person.fullName}</div>
                    <div className="event-meta">{it.age ? `Tròn ${it.age} tuổi` : ''}</div>
                  </>
                ) : (
                  <>
                    <div className="event-title">
                      🏯 {it.event.title} <span className="chip-mini">{EVENT_TYPE_LABELS[it.event.eventType]}</span>
                    </div>
                    <div className="event-meta">
                      {it.event.calendar === 'lunar' ? lunarDateText(it.event.day, it.event.month) : `ngày ${it.event.day}/${it.event.month} dương lịch`}
                      {it.event.location ? ` · ${it.event.location}` : ''}
                      {it.event.assignee ? ` · Phụ trách: ${it.event.assignee}` : ''}
                    </div>
                    {it.event.description ? <div className="event-desc">{it.event.description}</div> : null}
                  </>
                )}
              </div>
              <div className="event-side">
                <span className={`countdown ${it.daysLeft <= 7 ? 'urgent' : ''}`}>{countdownLabel(it.daysLeft)}</span>
                <div className="btn-row">
                  {it.kind === 'gio' ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPrayer(it)}>
                      📜 Văn khấn
                    </button>
                  ) : null}
                  {it.kind !== 'event' ? (
                    <Link className="btn btn-ghost btn-sm" to={`/?root=${it.person.id}`}>
                      Phả đồ
                    </Link>
                  ) : null}
                  {it.kind === 'event' && canEdit ? (
                    <>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(it.event)}>
                        Sửa
                      </button>
                      <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => remove(it.event)}>
                        Xoá
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editing ? (
        <EventForm
          initial={editing.id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      ) : null}
      {prayer ? <PrayerModal person={prayer.person} memorial={prayer} onClose={() => setPrayer(null)} /> : null}
    </div>
  );
}
