import { useState } from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';
import { pwRules, pwScore } from '../util.js';

// ช่องรหัสผ่านพร้อมปุ่มแสดง/ซ่อน ใช้ร่วมกันทั้งหน้าสมัคร เข้าสู่ระบบ และเปลี่ยนรหัสผ่าน
export function PwField({ id, label, value, onChange, error, auto, placeholder, show: showProp, toggle, autoFocus, describedBy }) {
  const [own, setOwn] = useState(false);
  const [caps, setCaps] = useState(false);
  const show = showProp ?? own;
  const flip = toggle ?? (() => setOwn(!own));
  return (
    <div>
      <label className="l" htmlFor={id}>{label}</label>
      <div className="pwbox">
        <input id={id} className={`in${error ? ' bad' : ''}`} type={show ? 'text' : 'password'} autoComplete={auto} value={value} onChange={onChange} placeholder={placeholder} aria-invalid={!!error} aria-describedby={[error ? `${id}-err` : null, describedBy].filter(Boolean).join(' ') || undefined} autoFocus={autoFocus} onKeyUp={(e) => setCaps(e.getModifierState?.('CapsLock') ?? false)} onBlur={() => setCaps(false)} />
        <button type="button" onClick={flip} aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      </div>
      {caps && <div className="help" role="status">Caps Lock เปิดอยู่</div>}
      {error && <div className="err" id={`${id}-err`}>{error}</div>}
    </div>
  );
}

const LABELS = ['', 'อ่อนมาก', 'พอใช้', 'ดี', 'แข็งแรง'];

export function PwMeter({ value }) {
  const score = pwScore(value);
  return (
    <div aria-live="polite">
      <div className={`meter s${score}`} aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="note" style={{ marginTop: 6 }}>{score ? `ความแข็งแรง: ${LABELS[score]}` : 'พิมพ์รหัสผ่านเพื่อดูความแข็งแรง'}</div>
      <ul className="ul" style={{ marginTop: 8, gap: 4 }}>
        {pwRules(value).map(([ok, t]) => (
          <li key={t} className="note" style={{ color: ok ? 'var(--ezt)' : 'var(--mu)' }}>{ok ? <Check size={14} /> : <X size={14} />}{t}</li>
        ))}
      </ul>
    </div>
  );
}
