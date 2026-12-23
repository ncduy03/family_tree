import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { buildPrayer } from '../utils/memorial.js';

/** Văn khấn ngày giỗ điền sẵn tên người mất, ngày giỗ; có thể sửa, sao chép, in. */
export default function PrayerModal({ person, memorial, onClose }) {
  const { settings } = useAuth();
  const [host, setHost] = useState(person.memorialHost || '');
  const initial = useMemo(
    () => buildPrayer({ person, memorial, clanName: settings?.clanName, origin: settings?.origin, host }),
    [person, memorial, settings, host],
  );
  const [text, setText] = useState(null);
  const value = text ?? initial;
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* trình duyệt chặn clipboard */
    }
  };

  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(
      `<html><head><meta charset="utf-8"><title>Văn khấn</title></head><body style="font-family:'Times New Roman',serif;font-size:18px;line-height:1.7;max-width:700px;margin:40px auto;white-space:pre-wrap"></body></html>`,
    );
    w.document.body.textContent = value;
    w.document.close();
    w.print();
  };

  return (
    <Modal
      title={`Văn khấn ngày giỗ — ${person.fullName}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setText(null)}>
            Khôi phục mẫu
          </button>
          <button type="button" className="btn btn-secondary" onClick={print}>
            🖨 In
          </button>
          <button type="button" className="btn btn-primary" onClick={copy}>
            {copied ? '✓ Đã sao chép' : 'Sao chép'}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="prayer-host">Tín chủ (người đứng khấn)</label>
        <input
          id="prayer-host"
          value={host}
          onChange={(e) => {
            setHost(e.target.value);
            setText(null);
          }}
          placeholder="Vd: Nguyễn Văn Cường cùng toàn gia"
        />
      </div>
      <textarea className="prayer-text" rows={18} value={value} onChange={(e) => setText(e.target.value)} />
      <p className="field-hint">Đây là bài văn khấn phổ thông, có thể chỉnh sửa trực tiếp cho phù hợp phong tục địa phương.</p>
    </Modal>
  );
}
