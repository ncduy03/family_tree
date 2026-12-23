import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import PersonPicker from '../../components/PersonPicker.jsx';
import { Avatar } from '../../components/FamilyTree/PersonCard.jsx';
import { solarToLunar } from '../../utils/lunar.js';
import { spouseLabel } from '../../utils/format.js';

const EMPTY = {
  fullName: '',
  aliasName: '',
  courtesyName: '',
  posthumousName: '',
  hanNomName: '',
  gender: '',
  birthDay: '',
  birthMonth: '',
  birthYear: '',
  isDeceased: false,
  deathDay: '',
  deathMonth: '',
  deathYear: '',
  deathLunarDay: '',
  deathLunarMonth: '',
  deathLunarLeap: false,
  memorialHost: '',
  burialPlace: '',
  burialLat: '',
  burialLng: '',
  siblingOrder: '',
  hometown: '',
  occupation: '',
  phone: '',
  email: '',
  avatarMediaId: '',
  notes: '',
  parentIds: [],
  spouseIds: [],
  spouseNotes: {}, // { [spouseId]: "Tục huyền" }
  childIds: [],
};

/** Chuyển dữ liệu API -> state form (null -> ''). */
const toForm = (p) => {
  const f = { ...EMPTY };
  for (const k of Object.keys(EMPTY)) {
    if (k in p && p[k] !== null && p[k] !== undefined) f[k] = p[k];
  }
  f.parentIds = (p.parents || []).map((x) => x.id);
  f.spouseIds = (p.spouses || []).map((x) => x.id); // API trả về đã sắp theo thứ tự hôn nhân
  f.spouseNotes = Object.fromEntries((p.spouses || []).filter((x) => x.marriageNote).map((x) => [x.id, x.marriageNote]));
  f.childIds = (p.children || []).map((x) => x.id);
  return f;
};

const MARRIAGE_NOTE_SUGGESTIONS = ['Vợ lẽ', 'Tục huyền', 'Tái giá', 'Đã ly hôn', 'Mất sớm'];

/**
 * Sắp thứ tự vợ/chồng (vợ cả, vợ hai...) và ghi chú từng cuộc hôn nhân.
 * Thứ tự trong mảng ids gửi lên server = thứ tự hôn nhân.
 */
function SpouseOrderEditor({ ids, notes, persons, onChange }) {
  const byId = new Map(persons.map((p) => [p.id, p]));
  const move = (i, d) => {
    const next = [...ids];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next, notes);
  };
  const setNote = (id, v) => onChange(ids, { ...notes, [id]: v });
  return (
    <div className="spouse-order">
      <div className="spouse-order-title">
        {ids.length > 1 ? 'Thứ tự hôn nhân & ghi chú' : 'Ghi chú hôn nhân'}
      </div>
      <datalist id="marriage-notes">
        {MARRIAGE_NOTE_SUGGESTIONS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      {ids.map((id, i) => {
        const p = byId.get(id) || { id, fullName: `#${id}` };
        return (
          <div key={id} className="spouse-order-row">
            <span className="spouse-order-label">{spouseLabel(p, i, ids.length)}</span>
            <span className="spouse-order-name">{p.fullName}</span>
            <input
              list="marriage-notes"
              placeholder="Ghi chú (vd: Tục huyền, Đã ly hôn)"
              value={notes[id] || ''}
              maxLength={100}
              onChange={(e) => setNote(id, e.target.value)}
            />
            {ids.length > 1 ? (
              <span className="spouse-order-move">
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} title="Lên trước">
                  ↑
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === ids.length - 1} onClick={() => move(i, 1)} title="Xuống sau">
                  ↓
                </button>
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function FieldError({ errors, name }) {
  return errors[name] ? <div className="field-error">{errors[name]}</div> : null;
}

function TextField({ label, name, form, setField, errors, placeholder, type = 'text', hint, ...rest }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        type={type}
        value={form[name]}
        onChange={(e) => setField(name, e.target.value)}
        placeholder={placeholder}
        className={errors[name] ? 'invalid' : ''}
        {...rest}
      />
      <FieldError errors={errors} name={name} />
      {hint ? <div className="field-hint">{hint}</div> : null}
    </div>
  );
}

function DateInputs({ prefix, label, form, setField, errors }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="date-row">
        <input
          type="number"
          min="1"
          max="31"
          placeholder="Ngày"
          value={form[`${prefix}Day`]}
          onChange={(e) => setField(`${prefix}Day`, e.target.value)}
          className={errors[`${prefix}Day`] ? 'invalid' : ''}
        />
        <span>/</span>
        <select
          value={form[`${prefix}Month`]}
          onChange={(e) => setField(`${prefix}Month`, e.target.value)}
          className={errors[`${prefix}Month`] ? 'invalid' : ''}
        >
          <option value="">Tháng</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Tháng {i + 1}
            </option>
          ))}
        </select>
        <span>/</span>
        <input
          type="number"
          min="1"
          max="9999"
          placeholder="Năm"
          value={form[`${prefix}Year`]}
          onChange={(e) => setField(`${prefix}Year`, e.target.value)}
          className={`year ${errors[`${prefix}Year`] ? 'invalid' : ''}`}
        />
      </div>
      {['Day', 'Month', 'Year'].map((k) => (
        <FieldError key={k} errors={errors} name={`${prefix}${k}`} />
      ))}
      <div className="field-hint">Có thể chỉ nhập một phần (vd chỉ năm) nếu không nhớ rõ.</div>
    </div>
  );
}

export default function PersonFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const personId = isEdit ? Number(id) : null;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { canEdit, isAdmin } = useAuth();
  const proposeMode = !canEdit; // thành viên thường: gửi đề xuất thay vì sửa trực tiếp

  const [form, setForm] = useState(EMPTY);
  const [persons, setPersons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [errors, setErrors] = useState({});
  const [proposalNote, setProposalNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [motherChoices, setMotherChoices] = useState([]); // vợ/chồng của cha/mẹ khi bấm "+ Thêm con"
  const avatarInput = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setErrors({});
    setMotherChoices([]);
    Promise.all([api.listPersons(), isEdit ? api.getPerson(personId) : Promise.resolve(null)])
      .then(([list, person]) => {
        if (cancelled) return;
        setPersons(list);
        if (person) {
          setForm(toForm(person));
        } else {
          // Điền sẵn từ nút "Thêm con" / "Thêm vợ/chồng": ?parentId=..&spouseId=..
          const next = { ...EMPTY };
          const parent = list.find((p) => p.id === Number(searchParams.get('parentId')));
          if (parent) {
            next.parentIds = [parent.id];
            // Nếu cha/mẹ chỉ có đúng 1 vợ/chồng -> tự thêm người đó làm cha/mẹ còn lại.
            if (parent.spouses.length === 1) next.parentIds.push(parent.spouses[0].id);
            // Nhiều vợ/chồng -> để người dùng chọn (nút chọn nhanh phía trên form)
            if (parent.spouses.length > 1) setMotherChoices(Object.assign([...parent.spouses], { parentName: parent.fullName }));
          }
          const spouseId = Number(searchParams.get('spouseId'));
          if (list.some((p) => p.id === spouseId)) next.spouseIds = [spouseId];
          setForm(next);
        }
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isEdit, personId, searchParams]);

  const others = useMemo(() => persons.filter((p) => p.id !== personId), [persons, personId]);

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const computeLunar = () => {
    const d = Number(form.deathDay);
    const m = Number(form.deathMonth);
    const y = Number(form.deathYear);
    if (!d || !m || !y) {
      setErrors((e) => ({ ...e, deathLunarDay: 'Cần nhập đủ ngày/tháng/năm mất dương lịch để quy đổi' }));
      return;
    }
    const l = solarToLunar(d, m, y);
    setForm((f) => ({ ...f, deathLunarDay: l.day, deathLunarMonth: l.month, deathLunarLeap: l.leap }));
    setErrors((e) => ({ ...e, deathLunarDay: undefined }));
  };

  const pickMyLocation = () => {
    if (!navigator.geolocation) return setError('Trình duyệt không hỗ trợ định vị');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setField('burialLat', pos.coords.latitude.toFixed(6));
        setField('burialLng', pos.coords.longitude.toFixed(6));
      },
      () => setError('Không lấy được vị trí. Hãy cho phép trình duyệt truy cập vị trí.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  /** Dán "21.0285, 105.8542" (copy từ Google Maps) vào ô vĩ độ -> tự tách. */
  const onLatPaste = (e) => {
    const text = e.clipboardData.getData('text');
    const m = /(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/.exec(text);
    if (m) {
      e.preventDefault();
      setField('burialLat', m[1]);
      setField('burialLng', m[2]);
    }
  };

  const uploadAvatar = async (file) => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const media = await api.uploadMedia(file, { personId, category: 'portrait', title: `Chân dung ${form.fullName}`, setAsAvatar: 1 });
      setField('avatarMediaId', media.id);
      setInfo('Đã cập nhật ảnh đại diện');
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim()) {
      setErrors({ fullName: 'Họ và tên là bắt buộc' });
      return;
    }
    setSaving(true);
    setError('');
    setErrors({});
    try {
      if (proposeMode) {
        await api.createProposal({ action: isEdit ? 'update' : 'create', personId, data: form, note: proposalNote });
        navigate('/admin/proposals', { state: { flash: 'Đã gửi đề xuất. Quản trị viên sẽ xem xét và duyệt.' } });
        return;
      }
      const saved = isEdit ? await api.updatePerson(personId, form) : await api.createPerson(form);
      navigate('/admin', { state: { flash: `Đã ${isEdit ? 'cập nhật' : 'thêm'} "${saved.fullName}"` } });
    } catch (err) {
      setError(err.message);
      setErrors(err.details || {});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (proposeMode) {
      const note = window.prompt(`Đề xuất xoá "${form.fullName}". Lý do (không bắt buộc):`);
      if (note === null) return;
      try {
        await api.createProposal({ action: 'delete', personId, note });
        navigate('/admin/proposals', { state: { flash: 'Đã gửi đề xuất xoá.' } });
      } catch (err) {
        setError(err.message);
      }
      return;
    }
    if (!window.confirm(`Xoá "${form.fullName}" và toàn bộ liên kết của người này?\n(Quản trị viên có thể khôi phục trong Nhật ký thay đổi.)`)) return;
    try {
      await api.deletePerson(personId);
      navigate('/admin', { state: { flash: `Đã xoá "${form.fullName}"` } });
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <div className="page-loading">Đang tải…</div>;

  // Không cho chọn trùng 1 người ở nhiều vai trò.
  const exclude = (...keys) => keys.flatMap((k) => form[k]);
  const fp = { form, setField, errors };

  return (
    <div className="container narrow">
      <div className="page-header">
        <div>
          <Link to="/admin" className="back-link">
            ‹ Danh sách thành viên
          </Link>
          <h2>
            {proposeMode ? 'Đề xuất: ' : ''}
            {isEdit ? `Sửa ${form.fullName || '…'}` : 'Thêm thành viên mới'}
          </h2>
        </div>
        {isEdit ? (
          <div className="header-actions">
            <Link className="btn btn-ghost btn-sm" to={`/admin/persons/new?parentId=${personId}`}>
              + Thêm con
            </Link>
            <Link className="btn btn-ghost btn-sm" to={`/admin/persons/new?spouseId=${personId}`}>
              + Thêm vợ/chồng
            </Link>
            <Link className="btn btn-ghost btn-sm" to={`/?root=${personId}`}>
              🌿 Xem trên phả đồ
            </Link>
            {isAdmin ? (
              <Link className="btn btn-ghost btn-sm" to={`/admin/history?entityType=person&entityId=${personId}`}>
                🕘 Lịch sử
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {proposeMode ? (
        <div className="alert alert-info">
          Bạn đang ở vai trò <strong>Thành viên</strong>: thay đổi sẽ được gửi thành <strong>đề xuất</strong> để quản trị viên duyệt.
        </div>
      ) : null}
      {motherChoices.length && form.parentIds.length < 2 ? (
        // "+ Thêm con" cho người có nhiều vợ/chồng: chọn nhanh mẹ/cha còn lại
        <div className="alert alert-info quick-parent">
          <span>{motherChoices.parentName} có {motherChoices.length} vợ/chồng. Con của ai?</span>
          {motherChoices.map((s, i) => (
            <button
              key={s.id}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setField('parentIds', [...form.parentIds.filter((x) => x !== s.id), s.id])}
            >
              {spouseLabel(s, i, motherChoices.length)}: {s.fullName}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <div className="alert alert-error">{error}</div> : null}
      {info ? <div className="alert alert-success">{info}</div> : null}

      <form className="card form" onSubmit={submit} noValidate>
        <h3 className="form-section">Thông tin cá nhân</h3>

        <div className="avatar-row">
          {isEdit && canEdit ? (
            <div className="avatar-edit">
              <Avatar person={{ ...form, avatarMediaId: form.avatarMediaId || null }} className="detail-avatar" />
              <input ref={avatarInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => uploadAvatar(e.target.files?.[0])} />
              <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => avatarInput.current?.click()}>
                {uploading ? 'Đang tải…' : '📷 Đổi ảnh'}
              </button>
              {form.avatarMediaId ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setField('avatarMediaId', '')}>
                  Bỏ ảnh
                </button>
              ) : null}
            </div>
          ) : null}
          <div className="avatar-row-main">
            <div className="field">
              <label htmlFor="fullName">
                Họ và tên <span className="required">*</span>
              </label>
              <input
                id="fullName"
                value={form.fullName}
                onChange={(e) => setField('fullName', e.target.value)}
                placeholder="Vd: Nguyễn Văn An"
                className={errors.fullName ? 'invalid' : ''}
                autoFocus={!isEdit}
                maxLength={200}
              />
              <FieldError errors={errors} name="fullName" />
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="gender">Giới tính</label>
                <select id="gender" value={form.gender} onChange={(e) => setField('gender', e.target.value)}>
                  <option value="">— Chưa rõ —</option>
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                  <option value="other">Khác</option>
                </select>
              </div>
              <TextField label="Thứ tự con trong gia đình" name="siblingOrder" type="number" min="1" max="100" placeholder="Vd: 1 (con cả)" {...fp} />
            </div>
          </div>
        </div>

        <details className="more-fields" open={!!(form.aliasName || form.courtesyName || form.posthumousName || form.hanNomName)}>
          <summary>Tên húy, tên tự, thụy hiệu, tên chữ Hán Nôm</summary>
          <div className="grid-2">
            <TextField label="Tên húy / tên thường gọi" name="aliasName" placeholder="Vd: Cả Tý" {...fp} />
            <TextField label="Tên tự" name="courtesyName" {...fp} />
            <TextField label="Thụy hiệu" name="posthumousName" {...fp} />
            <TextField label="Tên chữ Hán Nôm" name="hanNomName" placeholder="Vd: 阮文安" {...fp} />
          </div>
        </details>

        <DateInputs prefix="birth" label="Ngày / Tháng / Năm sinh" {...fp} />

        <div className="grid-2">
          <TextField label="Quê quán / nơi sinh" name="hometown" {...fp} />
          <TextField label="Nghề nghiệp / học vị / chức vụ" name="occupation" {...fp} />
          <TextField label="Số điện thoại" name="phone" type="tel" hint="Chỉ người đã đăng nhập mới thấy" {...fp} />
          <TextField label="Email" name="email" type="email" hint="Chỉ người đã đăng nhập mới thấy" {...fp} />
        </div>

        <label className="checkbox">
          <input type="checkbox" checked={form.isDeceased} onChange={(e) => setField('isDeceased', e.target.checked)} />
          Đã mất
        </label>

        {form.isDeceased ? (
          <div className="sub-section">
            <DateInputs prefix="death" label="Ngày / Tháng / Năm mất (dương lịch)" {...fp} />

            <div className="field">
              <label>Ngày giỗ (âm lịch)</label>
              <div className="date-row">
                <input
                  type="number"
                  min="1"
                  max="30"
                  placeholder="Ngày"
                  value={form.deathLunarDay}
                  onChange={(e) => setField('deathLunarDay', e.target.value)}
                  className={errors.deathLunarDay ? 'invalid' : ''}
                />
                <span>/</span>
                <select value={form.deathLunarMonth} onChange={(e) => setField('deathLunarMonth', e.target.value)}>
                  <option value="">Tháng âm</option>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      Tháng {i + 1}
                    </option>
                  ))}
                </select>
                <label className="checkbox inline">
                  <input type="checkbox" checked={!!form.deathLunarLeap} onChange={(e) => setField('deathLunarLeap', e.target.checked)} /> nhuận
                </label>
                <button type="button" className="btn btn-ghost btn-sm" onClick={computeLunar}>
                  ↺ Tính từ ngày mất
                </button>
              </div>
              <FieldError errors={errors} name="deathLunarDay" />
              <FieldError errors={errors} name="deathLunarMonth" />
              <div className="field-hint">Hệ thống tự đổi sang dương lịch mỗi năm, đếm ngược và hiển thị trong Lịch giỗ.</div>
            </div>

            <TextField label="Người / chi lo giỗ" name="memorialHost" placeholder="Vd: Chi trưởng — anh Cường" {...fp} />
            <TextField label="Nơi an táng" name="burialPlace" placeholder="Vd: Nghĩa trang làng X, khu B, hàng 3" {...fp} />
            <div className="field">
              <label>Tọa độ mộ (vĩ độ, kinh độ)</label>
              <div className="date-row">
                <input
                  type="number"
                  step="any"
                  placeholder="Vĩ độ, vd 21.0285"
                  value={form.burialLat}
                  onChange={(e) => setField('burialLat', e.target.value)}
                  onPaste={onLatPaste}
                  className={errors.burialLat ? 'invalid' : ''}
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Kinh độ, vd 105.8542"
                  value={form.burialLng}
                  onChange={(e) => setField('burialLng', e.target.value)}
                  className={errors.burialLng ? 'invalid' : ''}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={pickMyLocation} title="Khi đang đứng tại mộ">
                  📍 Vị trí hiện tại
                </button>
              </div>
              <FieldError errors={errors} name="burialLat" />
              <FieldError errors={errors} name="burialLng" />
              <div className="field-hint">
                Mẹo: trên Google Maps, nhấn giữ vào vị trí mộ để sao chép tọa độ rồi dán vào ô vĩ độ.
                {form.burialLat && form.burialLng ? (
                  <>
                    {' '}
                    <a href={`https://www.google.com/maps/search/?api=1&query=${form.burialLat},${form.burialLng}`} target="_blank" rel="noreferrer">
                      Kiểm tra trên bản đồ ↗
                    </a>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="notes">Tiểu sử / ghi chú</label>
          <textarea
            id="notes"
            rows={4}
            value={form.notes}
            onChange={(e) => setField('notes', e.target.value)}
            placeholder="Cuộc đời, sự nghiệp, công đức với dòng họ…"
            maxLength={10000}
          />
        </div>

        <h3 className="form-section">Quan hệ gia đình</h3>

        <PersonPicker
          label="Cha / Mẹ (tối đa 2)"
          value={form.parentIds}
          onChange={(v) => setField('parentIds', v)}
          persons={others}
          excludeIds={exclude('spouseIds', 'childIds')}
          max={2}
          error={errors.parentIds}
        />
        <PersonPicker
          label="Vợ / Chồng"
          value={form.spouseIds}
          onChange={(v) => setField('spouseIds', v)}
          persons={others}
          excludeIds={exclude('parentIds', 'childIds')}
          error={errors.spouseIds}
          hint="Có thể chọn nhiều người (một ông nhiều bà, tục huyền, tái giá…). Thứ tự chọn = thứ tự hôn nhân, sắp lại ở bảng bên dưới."
        />
        {form.spouseIds.length ? (
          <SpouseOrderEditor
            ids={form.spouseIds}
            notes={form.spouseNotes}
            persons={persons}
            onChange={(ids, notes) => setForm((f) => ({ ...f, spouseIds: ids, spouseNotes: notes }))}
          />
        ) : null}
        <PersonPicker
          label="Con"
          value={form.childIds}
          onChange={(v) => setField('childIds', v)}
          persons={others}
          excludeIds={exclude('parentIds', 'spouseIds')}
          error={errors.childIds}
          hint='Chỉ chọn được người đã có trong hệ thống. Muốn thêm con mới, lưu trước rồi bấm "+ Thêm con".'
        />

        {proposeMode ? (
          <div className="field">
            <label htmlFor="proposalNote">Ghi chú cho người duyệt</label>
            <textarea
              id="proposalNote"
              rows={2}
              value={proposalNote}
              onChange={(e) => setProposalNote(e.target.value)}
              placeholder="Nguồn thông tin, lý do thay đổi…"
            />
          </div>
        ) : null}

        <div className="form-actions">
          {isEdit ? (
            <button type="button" className="btn btn-danger-ghost" onClick={remove}>
              {proposeMode ? 'Đề xuất xoá' : 'Xoá thành viên'}
            </button>
          ) : (
            <span />
          )}
          <div className="form-actions-right">
            <Link to="/admin" className="btn btn-ghost">
              Huỷ
            </Link>
            <button className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu…' : proposeMode ? 'Gửi đề xuất' : isEdit ? 'Lưu thay đổi' : 'Thêm thành viên'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
