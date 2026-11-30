import { useState } from 'react';
import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import { User, Pencil, Lock, Eye, EyeOff, Check, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFetch } from '../hooks.js';
import { Avatar, DiffChip, BadgeIcon, tierClass, Loading, ErrorBox, useToast } from '../components/ui.jsx';
import { fmt, ago, dateTh, pwRules, pwScore } from '../util.js';

function Overview() {
  const { user } = useAuth();
  const { data: p, loading, error, reload } = useFetch('/leaderboard/me', [user.points]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  return (
    <>
      <div className="kpis">
        <div className="card kpi"><span>คะแนนสะสม</span><b>{fmt(p.points)}</b></div>
        <div className="card kpi"><span>อันดับ</span><b>#{p.rank}</b><small style={{ color: 'var(--mu)' }}>จาก {fmt(p.totalPlayers)} คน</small></div>
        <div className="card kpi"><span>ด่านที่ผ่าน</span><b>{p.solvesCount}</b></div>
        <div className="card kpi"><span>ความคืบหน้า</span><b>{p.progress}%</b></div>
      </div>
      <section className="card">
        <div className="h">ด่านที่ผ่านล่าสุด</div>
        {p.recentSolves.length ? p.recentSolves.map((s) => (
          <div className="slot" key={s.labId}>
            <div><Link to={`/labs/${s.labId}`}><b>{s.title}</b></Link><span className="note">{ago(s.solvedAt)}</span></div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><DiffChip d={s.difficulty} /><b className="mono">+{s.points}</b></div>
          </div>
        )) : <p className="pad note">ยังไม่เคยผ่านด่านไหน <Link to="/labs" style={{ color: 'var(--pr)' }}>เริ่มที่ด่านแรก</Link></p>}
      </section>
      <section className="card">
        <div className="h">เหรียญที่ครอบครอง</div>
        <div className="pad" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {p.badges.length ? p.badges.map((b) => <span key={b.id} className={`med ${tierClass(b.tier)}`} title={b.name}><BadgeIcon name={b.icon} /></span>) : <span className="note">ยังไม่มีเหรียญ</span>}
        </div>
      </section>
    </>
  );
}

function Edit() {
  const { user, patchUser } = useAuth();
  const { toast } = useToast();
  const [bio, setBio] = useState(user.bio || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await api('/auth/me', { method: 'PATCH', body: { bio: bio.trim() || null } });
      patchUser({ bio: r.data.bio });
      toast('บันทึกโปรไฟล์แล้ว');
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={save}>
      <div className="h">แก้ไขโปรไฟล์<small>คนอื่นเห็นข้อมูลส่วนนี้</small></div>
      <div className="pad stack">
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Avatar name={user.username} size="lg" />
          <div><b>รูปประจำตัว</b><p className="note">สร้างอัตโนมัติจากชื่อผู้ใช้ ชื่อเดิมจะได้ลายเดิมเสมอ</p></div>
        </div>
        <div><label className="l" htmlFor="pf-user">ชื่อผู้ใช้</label><input id="pf-user" className="in" value={user.username} disabled /><div className="help">เปลี่ยนชื่อผู้ใช้ยังไม่รองรับ</div></div>
        <div><label className="l" htmlFor="pf-email">อีเมล</label><input id="pf-email" className="in" value={user.email} disabled /></div>
        <div>
          <label className="l" htmlFor="bio">แนะนำตัว</label>
          <textarea id="bio" className="in" rows={3} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} />
          <div className="help">{bio.length} / 280 ตัวอักษร</div>
        </div>
        {err && <div className="err">{err}</div>}
        <div><button className="btn pr" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึกการเปลี่ยนแปลง'}</button></div>
      </div>
    </form>
  );
}

function PwField({ id, label, value, onChange, error, show, toggle, auto }) {
  return (
    <div>
      <label className="l" htmlFor={id}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input id={id} className={`in${error ? ' bad' : ''}`} type={show ? 'text' : 'password'} autoComplete={auto} value={value} onChange={onChange} style={{ paddingRight: 42 }} aria-invalid={!!error} />
        <button type="button" onClick={toggle} aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} style={{ position: 'absolute', right: 4, top: 3, border: 0, background: 'none', width: 32, height: 32, color: 'var(--mu)' }}>
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error && <div className="err">{error}</div>}
    </div>
  );
}

function Security() {
  const { logoutAll } = useAuth();
  const { toast, confirm } = useToast();
  const [f, setF] = useState({ a: '', b: '', c: '' });
  const [er, setEr] = useState({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const score = pwScore(f.b);
  const L = ['', 'อ่อนมาก', 'พอใช้', 'ดี', 'แข็งแรง'];
  const C = ['', 'var(--dg)', 'var(--md)', 'var(--te)', 'var(--ezt)'];
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); if (er[k]) setEr({ ...er, [k]: undefined }); };

  const submit = async (e) => {
    e.preventDefault();
    const x = {};
    if (!f.a) x.a = 'กรอกรหัสผ่านปัจจุบัน';
    if (!f.b) x.b = 'กรอกรหัสผ่านใหม่';
    else if (f.b.length < 8) x.b = 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร';
    else if (f.b === f.a) x.b = 'รหัสใหม่ต้องไม่ซ้ำรหัสเดิม';
    if (f.c !== f.b) x.c = 'รหัสผ่านไม่ตรงกัน';
    setEr(x);
    if (Object.keys(x).length) return;
    setBusy(true);
    try {
      await api('/auth/me/password', { method: 'POST', body: { currentPassword: f.a, newPassword: f.b } });
      setF({ a: '', b: '', c: '' });
      toast('เปลี่ยนรหัสผ่านแล้ว');
    } catch (e2) {
      // รหัสเดิมผิดแสดงที่ช่องรหัสเดิม ส่วน error อื่นแสดงที่ช่องรหัสใหม่
      setEr(e2.status === 400 || e2.status === 401 ? { a: e2.message } : { b: e2.message });
    } finally { setBusy(false); }
  };

  return (
    <>
      <form className="card" onSubmit={submit} noValidate>
        <div className="h">เปลี่ยนรหัสผ่าน<small>ต้องใช้รหัสเดิมเพื่อยืนยันว่าเป็นคุณ</small></div>
        <div className="pad stack" style={{ maxWidth: 460 }}>
          <PwField id="p0" label="รหัสผ่านปัจจุบัน" value={f.a} onChange={set('a')} error={er.a} show={show} toggle={() => setShow(!show)} auto="current-password" />
          <PwField id="p1" label="รหัสผ่านใหม่" value={f.b} onChange={set('b')} error={er.b} show={show} toggle={() => setShow(!show)} auto="new-password" />
          <div>
            <div className="sbar">{[1, 2, 3, 4].map((k) => <i key={k} style={k <= score ? { background: C[score] } : undefined} />)}</div>
            <div className="note" style={{ marginTop: 6, color: score ? C[score] : undefined }}>{score ? `ความแข็งแรง: ${L[score]}` : 'พิมพ์รหัสผ่านใหม่เพื่อดูความแข็งแรง'}</div>
            <ul className="ul mt" style={{ marginTop: 8, gap: 4 }}>
              {pwRules(f.b).map(([ok, t]) => (
                <li key={t} className="note" style={{ color: ok ? 'var(--ezt)' : 'var(--mu)' }}>{ok ? <Check size={14} /> : <X size={14} />}{t}</li>
              ))}
            </ul>
          </div>
          <PwField id="p2" label="ยืนยันรหัสผ่านใหม่" value={f.c} onChange={set('c')} error={er.c} show={show} toggle={() => setShow(!show)} auto="new-password" />
          <div><button className="btn pr" disabled={busy}>{busy ? 'กำลังอัปเดต…' : 'อัปเดตรหัสผ่าน'}</button></div>
        </div>
      </form>
      <section className="card">
        <div className="h">ออกจากระบบทุกอุปกรณ์</div>
        <div className="pad" style={{ display: 'flex', gap: 14, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <p className="note" style={{ maxWidth: '50ch' }}>ถ้าสงสัยว่ามีคนอื่นใช้บัญชีของคุณ ให้ออกจากระบบทุกเครื่อง แล้วเข้าสู่ระบบใหม่พร้อมเปลี่ยนรหัสผ่าน</p>
          <button className="btn gh" type="button" onClick={() => confirm({ title: 'ออกจากระบบทุกอุปกรณ์?', body: 'ทุกเครื่องรวมเครื่องนี้ต้องเข้าสู่ระบบใหม่', ok: 'ออกจากระบบทั้งหมด', onOk: logoutAll })}>ออกจากระบบทุกเครื่อง</button>
        </div>
      </section>
    </>
  );
}

export default function Profile() {
  const { user } = useAuth();
  const { tab = 'overview' } = useParams();
  const T = [['overview', User, 'ภาพรวม', '/profile'], ['edit', Pencil, 'แก้ไขโปรไฟล์', '/profile/edit'], ['security', Lock, 'ความปลอดภัย', '/profile/security']];
  if (!T.some((t) => t[0] === tab)) return <Navigate to="/profile" replace />;
  return (
    <>
      <div className="ph">
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Avatar name={user.username} size="lg" />
          <div><h1>{user.username}</h1><p style={{ margin: 0 }}>{user.bio || 'ยังไม่ได้เขียนแนะนำตัว'} · เข้าร่วม {dateTh(user.createdAt)}</p></div>
        </div>
      </div>
      <div className="shell">
        <nav className="side" aria-label="โปรไฟล์">
          {T.map(([k, I, t, to]) => (
            <NavLink key={k} to={to} end className={() => (tab === k ? 'on' : '')} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 12px', borderRadius: 9, fontWeight: 500, color: tab === k ? 'var(--pr)' : 'var(--ink2)', background: tab === k ? 'var(--prs)' : 'none' }}>
              <I size={16} />{t}
            </NavLink>
          ))}
        </nav>
        <div className="stack">{tab === 'overview' ? <Overview /> : tab === 'edit' ? <Edit /> : <Security />}</div>
      </div>
    </>
  );
}
