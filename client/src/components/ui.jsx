import { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, Droplet, Bug, Terminal, Crown, Skull, Layers, Flame, Award, Lock, X } from 'lucide-react';
import { DIFF, DIFF_TH, fmt } from '../util.js';

// รูปประจำตัวลายพิกเซลสมมาตรเหมือน GitHub: ปกติสร้างจากชื่อผู้ใช้ (ชื่อเดิมได้ลายเดิมเสมอ)
// ถ้าผู้ใช้เลือกเอง avatar = "p:<seed>:<hue>" ใช้ seed และสีที่เลือกแทน
export const parseAvatar = (avatar) => {
  const m = /^p:(\d+):(\d+)$/.exec(avatar || '');
  return m ? { seed: Number(m[1]), hue: Number(m[2]) } : null;
};
const hashOf = (str) => {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
};
export function Avatar({ name = '?', avatar = null, id = null, size = '' }) {
  // รูปที่ผู้ใช้อัปโหลด (avatar = img:<รหัส>) ใช้ได้เมื่อรู้ id ของผู้ใช้
  if (id && /^img:\d+$/.test(avatar || '')) {
    return (
      <span className={`av ${size}`} aria-hidden="true">
        <img src={`/api/users/${id}/avatar?v=${avatar.slice(4)}`} alt="" width="100%" height="100%" loading="lazy" style={{ objectFit: 'cover', display: 'block' }} />
      </span>
    );
  }
  const pick = parseAvatar(avatar);
  const h = hashOf(pick ? `seed-${pick.seed}` : name);
  const hue = pick ? pick.hue : h % 360;
  const cells = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++)
      if ((h >>> (y * 3 + x + 3)) & 1 || (x === 0 && y === 2)) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
  return (
    <span className={`av ${size}`} aria-hidden="true">
      <svg viewBox="-1 -1 7 7" width="100%" height="100%">
        {cells.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={`hsl(${hue} 42% 40%)`} />
        ))}
      </svg>
    </span>
  );
}

export const DiffChip = ({ d }) => <span className={`chip ${DIFF[d] || 'nu'}`}>{DIFF_TH[d] || d}</span>;
export const Chip = ({ kind = 'nu', children }) => <span className={`chip ${kind}`}>{children}</span>;

const ICONS = { droplet: Droplet, bug: Bug, terminal: Terminal, crown: Crown, skull: Skull, layers: Layers, flame: Flame };
export const BadgeIcon = ({ name, size = 20 }) => {
  const I = ICONS[name] || Award;
  return <I size={size} />;
};
export const tierClass = (t) => (t || 'BRONZE').toLowerCase();

export function BadgeCard({ b, got }) {
  return (
    <div className="card pad" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <span className={`med ${got ? tierClass(b.tier) : 'off'}`}>{got ? <BadgeIcon name={b.icon} /> : <Lock size={20} />}</span>
      <div style={{ minWidth: 0 }}>
        <b style={got ? undefined : { color: 'var(--mu)' }}>{b.name}</b>
        <p className="note">{b.description}</p>
      </div>
    </div>
  );
}

export function LabCard({ lab }) {
  return (
    <Link to={`/labs/${lab.id}`} className={`lab${lab.isSolved ? ' sol' : ''}`}>
      <div className="b">
        <div className="r">
          <DiffChip d={lab.difficulty} />
          <span className="pt">+{lab.points}</span>
        </div>
        <h3>{lab.title}</h3>
        <p>{lab.shortDescription}</p>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {lab.tags.slice(0, 3).map((t) => (
            <span key={t} className="tag">{t}</span>
          ))}
        </div>
      </div>
      <div className="f">
        <span>{fmt(lab.solvesCount)} คนผ่านแล้ว</span>
        {lab.isSolved ? (
          <span className="ok"><Check size={14} />ผ่านแล้ว</span>
        ) : (
          <span style={{ color: 'var(--pr)', fontWeight: 600 }}>เปิดด่าน</span>
        )}
      </div>
    </Link>
  );
}

// แถวด่านแบบตารางเวลา: ตัวเลขคะแนนใหญ่ ชื่อด่าน ระดับ และสถานะ
export function LabLane({ lab, next, compact }) {
  return (
    <Link to={`/labs/${lab.id}`} className={`lane${next ? ' next' : ''}${lab.isSolved ? ' sol' : ''}`}>
      <span className="fig">{lab.points}</span>
      <span><b>{lab.title}</b><small>{compact ? `${DIFF_TH[lab.difficulty]} · ` : ''}{lab.shortDescription}</small></span>
      {!compact && <DiffChip d={lab.difficulty} />}
      {lab.isSolved ? <span className="chip easy"><Check size={13} />ผ่านแล้ว</span> : next ? <span className="chip pr">ถัดไป</span> : compact ? <span /> : <span className="chip nu">เปิดดู</span>}
    </Link>
  );
}

// ตารางด่าน จัดกลุ่มตามระดับ (grouped) หรือเรียงต่อกันตามลำดับที่ได้มา
export function Timetable({ labs, grouped = true, showNext = false }) {
  const nextId = showNext ? labs.find((l) => !l.isSolved)?.id : null;
  if (!grouped) return <div className="tt">{labs.map((l) => <LabLane key={l.id} lab={l} next={l.id === nextId} />)}</div>;
  return (
    <div className="tt">
      {['EASY', 'MEDIUM', 'HARD'].map((d) => {
        const g = labs.filter((l) => l.difficulty === d);
        return g.length ? (
          <section key={d}>
            <h3>{DIFF_TH[d]} · {g.length} ด่าน</h3>
            {g.map((l) => <LabLane key={l.id} lab={l} next={l.id === nextId} />)}
          </section>
        ) : null;
      })}
    </div>
  );
}

export function LeaderRow({ e, meId }) {
  const me = e.id === meId;
  return (
    <div className={`row${me ? ' me' : ''}`}>
      <span className={`rk ${e.rank <= 3 ? 'r' + e.rank : ''}`}>{e.rank}</span>
      <Avatar name={e.username} size="sm" />
      <div className="nm">
        <b><Link to={`/players/${e.id}`} className="plink">{e.username}</Link>{me && <span className="you">คุณ</span>}</b>
        <span>ผ่าน {e.solvesCount} ด่าน</span>
      </div>
      <div className="pts"><b>{fmt(e.points)}</b><span>คะแนน</span></div>
    </div>
  );
}

// แถบเลเวล: เลเวลปัจจุบัน และคะแนนที่ต้องเก็บอีกเท่าไรจะขึ้นเลเวลถัดไป
export function LevelBar({ level }) {
  if (!level) return null;
  const pct = Math.min(100, Math.round((level.xp / level.xpToNext) * 100));
  return (
    <div>
      <div className="kv" style={{ padding: 0 }}><span>เลเวล {level.level}</span><b>อีก {fmt(level.xpToNext - level.xp)} คะแนนถึงเลเวล {level.level + 1}</b></div>
      <div className="prog te" style={{ marginTop: 8 }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="ความคืบหน้าเลเวล"><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export const Loading = ({ text = 'กำลังโหลด…' }) => (
  <div role="status" aria-label={text}>
    <div className="skel" /><div className="skel" /><div className="skel" /><span className="note">{text}</span>
  </div>
);

export function ErrorBox({ error, retry }) {
  return (
    <div className="card pad" style={{ textAlign: 'center', padding: 40 }}>
      <b>โหลดข้อมูลไม่สำเร็จ</b>
      <p className="note" style={{ marginTop: 4 }}>{error?.message || 'ลองใหม่อีกครั้ง'}</p>
      {retry && <button className="btn gh sm" style={{ marginTop: 12 }} onClick={retry}>ลองอีกครั้ง</button>}
    </div>
  );
}

export const Empty = ({ title, hint, children }) => (
  <div className="card pad" style={{ textAlign: 'center', padding: 40 }}>
    <b>{title}</b>
    {hint && <p className="note" style={{ marginTop: 4 }}>{hint}</p>}
    {children}
  </div>
);

export const PageHead = ({ title, desc, children }) => (
  <div className="ph">
    <div><h1>{title}</h1>{desc && <p>{desc}</p>}</div>
    {children}
  </div>
);

// ---------- toast + modal ----------
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [msg, setMsg] = useState('');
  const [modal, setModal] = useState(null);
  const toast = useCallback((m) => setMsg(m), []);
  const confirm = useCallback((o) => setModal(o), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 3000);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && setModal(null);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <ToastCtx.Provider value={{ toast, confirm }}>
      {children}
      <div id="toast" className={msg ? 'on' : ''} role="status">{msg}</div>
      <div className={`modal${modal ? ' on' : ''}`} onClick={(e) => e.target === e.currentTarget && setModal(null)}>
        {modal && (
          <div className="box" role="dialog" aria-modal="true">
            <h3>{modal.title}</h3>
            {modal.body && <p className="note">{modal.body}</p>}
            {modal.children}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn gh" onClick={() => setModal(null)}>ยกเลิก</button>
              <button
                className={`btn ${modal.danger ? 'dg' : 'pr'}`}
                onClick={async () => {
                  try {
                    await modal.onOk?.();
                    setModal(null);
                  } catch (e) {
                    setModal(null);
                    toast(e.message);
                  }
                }}
              >
                {modal.ok || 'ยืนยัน'}
              </button>
            </div>
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

export function Drawer({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <>
      <div className="modal on" style={{ zIndex: 55, background: 'rgba(18,32,58,.25)' }} onClick={onClose} />
      <aside className="drawer on" role="dialog" aria-label={title}>
        <div className="dh">{title}<button className="btn gh sm" onClick={onClose} aria-label="ปิด"><X size={16} /></button></div>
        <div className="db">{children}</div>
        {footer && <div className="df">{footer}</div>}
      </aside>
    </>
  );
}
