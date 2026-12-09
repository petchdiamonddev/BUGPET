import { useRef, useState } from 'react';
import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import { User, Pencil, Lock, ShieldCheck, Download, Monitor, Smartphone, Shuffle, Upload } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFetch } from '../hooks.js';
import ProfileHeader from '../components/ProfileHeader.jsx';
import { PwField, PwMeter } from '../components/PwField.jsx';
import { TERMS_VERSION } from '../legal.js';
import { deviceName } from '../device.js';
import { Avatar, parseAvatar, DiffChip, BadgeIcon, LevelBar, tierClass, Loading, ErrorBox, useToast } from '../components/ui.jsx';
import { fmt, ago, dateTh } from '../util.js';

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
      <section className="card pad"><LevelBar level={p.level ?? user.level} /></section>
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

const HUES = [210, 175, 140, 95, 45, 20, 350, 320, 280, 245];
const rnd = () => Math.floor(Math.random() * 1_000_000);

// เลือกรูปประจำตัว: เลือกลายจากตัวเลือกที่สุ่มให้ + เลือกสี หรือกลับไปใช้ลายตามชื่อผู้ใช้
function AvatarPicker({ id, name, value, onChange, onPick, pendingUrl, onCancelPending, error }) {
  const cur = parseAvatar(value);
  const isImg = /^img:/.test(value || '');
  const file = useRef(null);
  const [seeds, setSeeds] = useState(() => Array.from({ length: 8 }, rnd));
  const hue = cur ? cur.hue : 210;
  return (
    <fieldset className="avpick">
      <legend>รูปประจำตัว</legend>
      <div className="avtop">
        {pendingUrl
          ? <span className="av lg"><img src={pendingUrl} alt="ตัวอย่างรูปที่เลือก" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></span>
          : <Avatar name={name} avatar={value} id={id} size="lg" />}
        <div>
          <b>{pendingUrl ? 'รูปที่เลือก (ยังไม่ได้บันทึก)' : isImg ? 'รูปที่คุณอัปโหลด' : cur ? 'ลายที่ระบบสุ่มให้ / คุณเลือก' : 'ลายอัตโนมัติจากชื่อผู้ใช้'}</b>
          <p className="note">เลือกรูปของคุณเอง หรือเลือกลายและสีที่ชอบ การเปลี่ยนแปลงจะมีผลเมื่อกด "บันทึกการเปลี่ยนแปลง" ด้านล่างเท่านั้น</p>
          <div style={{ marginTop: 8 }}>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }} />
            <button type="button" className="btn gh sm" onClick={() => file.current?.click()}><Upload size={14} />เลือกรูป</button>
            {pendingUrl && <button type="button" className="btn gh sm" style={{ marginLeft: 8 }} onClick={onCancelPending}>ยกเลิกรูปที่เลือก</button>}
          </div>
          {error && <div className="err" role="alert">{error}</div>}
          <p className="help">PNG, JPEG หรือ WebP ไม่เกิน 2 MB ระบบจะครอปเป็นสี่เหลี่ยมจัตุรัสและลบข้อมูลในไฟล์ (เช่น พิกัด GPS)</p>
        </div>
      </div>
      <div className="avgrid" role="radiogroup" aria-label="เลือกลาย">
        {seeds.map((sd) => {
          const code = `p:${sd}:${hue}`;
          return (
            <button key={sd} type="button" role="radio" aria-checked={cur?.seed === sd} className={cur?.seed === sd ? 'on' : ''} onClick={() => onChange(code)} aria-label={`ลายที่ ${sd}`}>
              <Avatar name={name} avatar={code} />
            </button>
          );
        })}
      </div>
      <div className="avtools">
        <div className="hues" role="radiogroup" aria-label="เลือกสี">
          {HUES.map((h) => (
            <button key={h} type="button" role="radio" aria-checked={cur?.hue === h} className={cur?.hue === h ? 'on' : ''} style={{ background: `hsl(${h} 42% 40%)` }} onClick={() => onChange(`p:${cur ? cur.seed : seeds[0]}:${h}`)} aria-label={`สี ${h}`} />
          ))}
        </div>
        <button type="button" className="btn gh sm" onClick={() => setSeeds(Array.from({ length: 8 }, rnd))}><Shuffle size={14} />สุ่มลายใหม่</button>
        {(cur || isImg) && <button type="button" className="btn gh sm" onClick={() => onChange(null)}>ใช้ลายตามชื่อผู้ใช้</button>}
      </div>
    </fieldset>
  );
}

function Edit() {
  const { user, patchUser } = useAuth();
  const { toast } = useToast();
  const [f, setF] = useState({ avatar: user.avatar || null, username: user.username, displayName: user.displayName || '', bio: user.bio || '', location: user.location || '', website: user.website || '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [pending, setPending] = useState(null); // รูปที่เลือกไว้แต่ยังไม่ได้บันทึก { file, url }
  const [picErr, setPicErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const dirty = !!pending || f.avatar !== (user.avatar || null) || f.username !== user.username || f.displayName !== (user.displayName || '') || f.bio !== (user.bio || '') || f.location !== (user.location || '') || f.website !== (user.website || '');
  const clearPending = () => setPending((p) => { if (p) URL.revokeObjectURL(p.url); return null; });
  // เลือกไฟล์แค่ตรวจเบื้องต้นและแสดงตัวอย่าง ยังไม่ส่งขึ้นเซิร์ฟเวอร์จนกว่าจะกดบันทึก
  const pick = (file) => {
    if (file.size > 2 * 1024 * 1024) return setPicErr('ไฟล์ใหญ่เกิน 2 MB');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return setPicErr('รองรับเฉพาะ PNG, JPEG และ WebP');
    setPicErr('');
    setPending((p) => { if (p) URL.revokeObjectURL(p.url); return { file, url: URL.createObjectURL(file) }; });
  };
  const choose = (avatar) => { clearPending(); setPicErr(''); setF({ ...f, avatar }); };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      let uploaded = null;
      if (pending) uploaded = (await api('/users/me/avatar', { method: 'PUT', body: pending.file })).data.avatar;
      const r = await api('/auth/me', { method: 'PATCH', body: { ...(pending || /^img:/.test(f.avatar || '') ? {} : { avatar: f.avatar }), username: f.username.trim(), displayName: f.displayName.trim() || null, bio: f.bio.trim() || null, location: f.location.trim() || null, website: f.website.trim() || null } });
      const { bio, username, displayName, location, website } = r.data;
      const avatar = uploaded ?? r.data.avatar;
      patchUser({ bio, username, displayName, location, website, avatar });
      clearPending();
      setF({ avatar: avatar || null, username, displayName: displayName || '', bio: bio || '', location: location || '', website: website || '' });
      toast('บันทึกโปรไฟล์แล้ว');
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={save}>
      <div className="h">แก้ไขโปรไฟล์<small>ข้อมูลส่วนนี้แสดงบนหน้าโปรไฟล์สาธารณะ</small></div>
      <div className="pad stack">
        <AvatarPicker id={user.id} name={f.username || user.username} value={f.avatar} onChange={choose} onPick={pick} pendingUrl={pending?.url} onCancelPending={clearPending} error={picErr} />
        <div>
          <label className="l" htmlFor="pf-name">ชื่อที่แสดง</label>
          <input id="pf-name" className="in" value={f.displayName} onChange={set('displayName')} maxLength={40} placeholder="เช่น สมชาย ใจดี (ไม่บังคับ)" autoComplete="nickname" />
          <div className="help">แสดงเป็นชื่อหลักบนโปรไฟล์ ใช้ชื่อเล่นได้ ไม่จำเป็นต้องเป็นชื่อจริง</div>
        </div>
        <div>
          <label className="l" htmlFor="pf-user">ชื่อผู้ใช้</label>
          <input id="pf-user" className="in" value={f.username} onChange={set('username')} maxLength={24} autoComplete="username" />
          <div className="help">ตัวอักษรอังกฤษ ตัวเลข _ . - ยาว 3-24 ตัว รูปประจำตัวจะเปลี่ยนตามชื่อ</div>
        </div>
        <div>
          <label className="l" htmlFor="bio">แนะนำตัว</label>
          <textarea id="bio" className="in" rows={3} maxLength={280} value={f.bio} onChange={set('bio')} />
          <div className="help">{f.bio.length} / 280 ตัวอักษร</div>
        </div>
        <div className="two">
          <div>
            <label className="l" htmlFor="pf-loc">ที่อยู่โดยประมาณ</label>
            <input id="pf-loc" className="in" value={f.location} onChange={set('location')} maxLength={60} placeholder="เช่น กรุงเทพฯ" autoComplete="off" />
          </div>
          <div>
            <label className="l" htmlFor="pf-web">เว็บไซต์</label>
            <input id="pf-web" className="in" value={f.website} onChange={set('website')} maxLength={200} placeholder="https://example.com" inputMode="url" autoComplete="url" />
          </div>
        </div>
        <p className="note">ที่อยู่และเว็บไซต์เป็นข้อมูลที่ไม่บังคับ ควรใส่เฉพาะที่คุณยินดีให้ทุกคนเห็น เว้นว่างเพื่อลบออกได้เสมอ</p>
        {err && <div className="err" role="alert">{err}</div>}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn pr" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึกการเปลี่ยนแปลง'}</button>
          {dirty && !busy && <span className="note" role="status">มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก</span>}
        </div>
      </div>
    </form>
  );
}

function EmailForm() {
  const { user, patchUser } = useAuth();
  const { toast } = useToast();
  const [f, setF] = useState({ email: user.email, pw: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const changed = f.email.trim().toLowerCase() !== user.email;
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await api('/auth/me/email', { method: 'POST', body: { email: f.email.trim(), currentPassword: f.pw } });
      patchUser({ email: r.data.email });
      setF({ email: r.data.email, pw: '' });
      toast('เปลี่ยนอีเมลแล้ว');
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={save}>
      <div className="h">อีเมล<small>ไม่แสดงให้คนอื่นเห็น</small></div>
      <div className="pad stack" style={{ maxWidth: 460 }}>
        <div><label className="l" htmlFor="pf-email">อีเมล</label><input id="pf-email" type="email" className="in" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></div>
        {changed && (
          <div><label className="l" htmlFor="pf-email-pw">รหัสผ่านปัจจุบัน</label><input id="pf-email-pw" type="password" className="in" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} autoComplete="current-password" /><div className="help">ต้องใช้รหัสผ่านเพื่อยืนยันว่าเป็นคุณ</div></div>
        )}
        {err && <div className="err" role="alert">{err}</div>}
        <div><button className="btn pr" disabled={busy || !changed || !f.pw}>{busy ? 'กำลังบันทึก…' : 'เปลี่ยนอีเมล'}</button></div>
      </div>
    </form>
  );
}

function Sessions() {
  const { toast, confirm } = useToast();
  const { data, loading, error, reload } = useFetch('/auth/sessions', []);
  const revoke = (s) => confirm({
    title: 'ออกจากระบบอุปกรณ์นี้?',
    body: deviceName(s.userAgent),
    ok: 'ออกจากระบบ',
    danger: true,
    onOk: async () => { await api(`/auth/sessions/${s.id}`, { method: 'DELETE' }); reload(); toast('ออกจากระบบอุปกรณ์นั้นแล้ว'); },
  });
  return (
    <section className="card">
      <div className="h">อุปกรณ์ที่เข้าสู่ระบบอยู่</div>
      {loading ? <p className="pad note">กำลังโหลด…</p> : error ? <p className="pad note">{error.message}</p> : data.map((s) => {
        const Icon = /Android|iPhone|iPad/i.test(s.userAgent || '') ? Smartphone : Monitor;
        return (
          <div className="slot" key={s.id}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Icon size={20} color="var(--mu)" />
              <div><b>{deviceName(s.userAgent)}{s.current && <span className="chip te" style={{ marginLeft: 8 }}>เครื่องนี้</span>}</b><span className="note">ใช้ล่าสุด {ago(s.lastActiveAt)}{s.ip ? ` · IP ${s.ip}` : ''}</span></div>
            </div>
            {!s.current && <button className="btn gh sm" type="button" onClick={() => revoke(s)}>ออกจากระบบ</button>}
          </div>
        );
      })}
    </section>
  );
}

function DeleteAccount() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', pw: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (user.role === 'ADMIN') return null;
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api('/auth/me', { method: 'DELETE', body: { password: f.pw } });
      await logout();
    } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <section className="card" style={{ borderColor: '#f0b8b8' }}>
      <div className="h" style={{ color: 'var(--dg)' }}>ลบบัญชี</div>
      <div className="pad stack">
        <p className="note" style={{ maxWidth: '55ch' }}>ลบแล้วกู้คืนไม่ได้ คะแนน เหรียญ และประวัติการผ่านด่านทั้งหมดจะหายไป</p>
        {!open ? (
          <div><button className="btn dg" type="button" onClick={() => setOpen(true)}>ลบบัญชีของฉัน</button></div>
        ) : (
          <form className="stack" onSubmit={go} style={{ maxWidth: 460 }}>
            <div><label className="l" htmlFor="del-name">พิมพ์ชื่อผู้ใช้ <b>{user.username}</b> เพื่อยืนยัน</label><input id="del-name" className="in" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="off" /></div>
            <div><label className="l" htmlFor="del-pw">รหัสผ่าน</label><input id="del-pw" type="password" className="in" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} autoComplete="current-password" /></div>
            {err && <div className="err" role="alert">{err}</div>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn dg" disabled={busy || f.name !== user.username || !f.pw}>{busy ? 'กำลังลบ…' : 'ลบบัญชีถาวร'}</button>
              <button className="btn gh" type="button" onClick={() => setOpen(false)}>ยกเลิก</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function LoginHistory() {
  const { data, loading, error } = useFetch('/auth/me/logins', []);
  return (
    <section className="card">
      <div className="h">ประวัติการเข้าสู่ระบบ<small>เก็บ 90 วัน ตรวจดูว่ามีการเข้าที่คุณไม่ได้ทำหรือไม่</small></div>
      {loading ? <p className="pad note">กำลังโหลด…</p> : error ? <p className="pad note">{error.message}</p> : !data.length ? <p className="pad note">ยังไม่มีประวัติ</p> : data.map((e) => (
        <div className="slot" key={e.id}>
          <div>
            <b>{deviceName(e.userAgent)}</b>
            <span className="note">{e.ip ? `IP ${e.ip} · ` : ''}{ago(e.createdAt)}</span>
          </div>
          <span className={`chip ${e.success ? 'te' : 'hard'}`}>{e.success ? 'สำเร็จ' : 'รหัสผ่านไม่ถูกต้อง'}</span>
        </div>
      ))}
    </section>
  );
}

function Security() {
  const { logoutAll } = useAuth();
  const { toast, confirm } = useToast();
  const [f, setF] = useState({ a: '', b: '', c: '' });
  const [er, setEr] = useState({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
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
          <PwMeter value={f.b} />
          <PwField id="p2" label="ยืนยันรหัสผ่านใหม่" value={f.c} onChange={set('c')} error={er.c} show={show} toggle={() => setShow(!show)} auto="new-password" />
          <div><button className="btn pr" disabled={busy}>{busy ? 'กำลังอัปเดต…' : 'อัปเดตรหัสผ่าน'}</button></div>
        </div>
      </form>
      <Sessions />
      <section className="card">
        <div className="h">ออกจากระบบทุกอุปกรณ์</div>
        <div className="pad" style={{ display: 'flex', gap: 14, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <p className="note" style={{ maxWidth: '50ch' }}>ถ้าสงสัยว่ามีคนอื่นใช้บัญชีของคุณ ให้ออกจากระบบทุกเครื่อง แล้วเข้าสู่ระบบใหม่พร้อมเปลี่ยนรหัสผ่าน</p>
          <button className="btn gh" type="button" onClick={() => confirm({ title: 'ออกจากระบบทุกอุปกรณ์?', body: 'ทุกเครื่องรวมเครื่องนี้ต้องเข้าสู่ระบบใหม่', ok: 'ออกจากระบบทั้งหมด', onOk: logoutAll })}>ออกจากระบบทุกเครื่อง</button>
        </div>
      </section>
      <LoginHistory />
    </>
  );
}

function Privacy() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const r = await api('/auth/me/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `bugpet-${user.username}-data.json`; a.click();
      URL.revokeObjectURL(url);
      toast('ดาวน์โหลดข้อมูลแล้ว');
    } catch (e) { toast(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <section className="card">
        <div className="h">ความยินยอมของฉัน</div>
        <div className="pad stack">
          <p className="note">{user.termsAcceptedAt ? <>ยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัว เมื่อ {dateTh(user.termsAcceptedAt)} (เวอร์ชัน {user.termsVersion}){user.termsVersion !== TERMS_VERSION && ' · มีฉบับใหม่แล้ว'}</> : 'ยังไม่มีบันทึกการยอมรับ'}</p>
          <p style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: 0 }}><Link to="/terms" style={{ color: 'var(--pr)' }}>ข้อกำหนดการใช้งาน</Link><Link to="/privacy" style={{ color: 'var(--pr)' }}>นโยบายความเป็นส่วนตัว</Link><Link to="/cookies" style={{ color: 'var(--pr)' }}>นโยบายคุกกี้</Link></p>
        </div>
      </section>
      <section className="card">
        <div className="h">ข้อมูลของฉัน<small>สิทธิตาม PDPA: ขอเข้าถึงและรับสำเนาข้อมูล</small></div>
        <div className="pad stack">
          <p className="note" style={{ maxWidth: '58ch' }}>ดาวน์โหลดสำเนาข้อมูลของคุณเป็นไฟล์ JSON ประกอบด้วยโปรไฟล์ ด่านที่ผ่าน เหรียญ อุปกรณ์ที่ล็อกอิน และประวัติเข้าสู่ระบบ โดยไม่รวมรหัสผ่านและ token</p>
          <div><button className="btn gh" type="button" onClick={download} disabled={busy}><Download size={16} />{busy ? 'กำลังเตรียมไฟล์…' : 'ดาวน์โหลดข้อมูลของฉัน'}</button></div>
        </div>
      </section>
      <DeleteAccount />
    </>
  );
}

export default function Profile() {
  const { user } = useAuth();
  const { tab = 'overview' } = useParams();
  const T = [['overview', User, 'ภาพรวม', '/profile'], ['edit', Pencil, 'แก้ไขโปรไฟล์', '/profile/edit'], ['security', Lock, 'ความปลอดภัย', '/profile/security'], ['privacy', ShieldCheck, 'ข้อมูลและความเป็นส่วนตัว', '/profile/privacy']];
  if (!T.some((t) => t[0] === tab)) return <Navigate to="/profile" replace />;
  return (
    <>
      <ProfileHeader p={user}><p style={{ margin: '12px 0 0' }}><Link className="btn gh sm" to={`/players/${user.id}`}>ดูโปรไฟล์สาธารณะ</Link></p></ProfileHeader>
      <div className="shell">
        <nav className="side" aria-label="โปรไฟล์">
          {T.map(([k, I, t, to]) => (
            <NavLink key={k} to={to} end className={() => (tab === k ? 'on' : '')} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 12px', borderRadius: 9, fontWeight: 500, color: tab === k ? 'var(--pr)' : 'var(--ink2)', background: tab === k ? 'var(--prs)' : 'none' }}>
              <I size={16} />{t}
            </NavLink>
          ))}
        </nav>
        <div className="stack">{tab === 'overview' ? <Overview /> : tab === 'edit' ? <><Edit /><EmailForm /></> : tab === 'security' ? <Security /> : <Privacy />}</div>
      </div>
    </>
  );
}
