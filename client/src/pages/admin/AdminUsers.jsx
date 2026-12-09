import { useState } from 'react';
import { Search, Download, ShieldAlert, Info } from 'lucide-react';
import { api, qs } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useFetch, useDebounced } from '../../hooks.js';
import { Avatar, Chip, DiffChip, Drawer, Loading, ErrorBox, useToast } from '../../components/ui.jsx';
import { fmt, ago, dateTh } from '../../util.js';
import { deviceName } from '../../device.js';
import { TERMS_VERSION } from '../../legal.js';

function UserDrawer({ id, onClose, onChanged }) {
  const { user: me } = useAuth();
  const { toast, confirm } = useToast();
  const { data: u, loading, error, reload } = useFetch(id ? `/admin/users/${id}` : null, [id]);
  const [pw, setPw] = useState('');
  const isMe = u?.id === me.id;
  const act = async (fn, ok) => {
    try { await fn(); toast(ok); reload(); onChanged(); } catch (e) { toast(e.message); }
  };
  const patch = (body, ok) => act(() => api(`/admin/users/${id}`, { method: 'PATCH', body }), ok);
  return (
    <Drawer open={!!id} title="รายละเอียดผู้เล่น" onClose={onClose}>
      {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : u && (
        <>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <Avatar name={u.username} avatar={u.avatar} id={u.id} size="lg" />
            <div>
              <b style={{ fontSize: 17 }}>{u.username}</b>{isMe && <span className="you" style={{ marginLeft: 6 }}>คุณ</span>}
              <div className="note">{u.email}</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <Chip kind={u.role === 'ADMIN' ? 'pr' : 'nu'}>{u.role === 'ADMIN' ? 'ผู้ดูแล' : 'ผู้เล่น'}</Chip>
                <Chip kind={u.isBanned ? 'dg' : 'easy'}>{u.isBanned ? 'ถูกระงับ' : 'ปกติ'}</Chip>
              </div>
            </div>
          </div>
          <div className="kpis" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="card kpi"><span>คะแนน</span><b>{fmt(u.points)}</b></div>
            <div className="card kpi"><span>ด่านที่ผ่าน</span><b>{u.solves.length}</b></div>
          </div>
          {u.risk.length > 0 && (
            <div className="stack" style={{ gap: 6 }} aria-label="สัญญาณเสี่ยง">
              {u.risk.map((r) => (
                <div key={r.code} className={`risk ${r.level}`}>{r.level === 'info' || r.level === 'low' ? <Info size={16} /> : <ShieldAlert size={16} />}<span>{r.text}</span></div>
              ))}
            </div>
          )}
          <div className="kv"><span>ชื่อที่แสดง</span><b>{u.displayName || '—'}</b></div>
          <div className="kv"><span>ที่อยู่ / เว็บไซต์</span><b>{[u.location, u.website].filter(Boolean).join(' · ') || '—'}</b></div>
          <div className="kv"><span>สมัครเมื่อ</span><b>{dateTh(u.createdAt)}</b></div>
          <div className="kv"><span>IP ตอนสมัคร</span><b className="mono">{u.registeredIp || '—'}</b></div>
          <div className="kv"><span>ใช้งานล่าสุด</span><b>{ago(u.lastLoginAt)}</b></div>
          <div className="kv"><span>IP ล่าสุด</span><b className="mono">{u.lastLoginIp || '—'}</b></div>
          <div className="kv"><span>ล็อกอินผิดติดต่อกัน</span><b>{u.failedLogins} ครั้ง ({u.failed24h} ใน 24 ชม.)</b></div>
          <div className="kv"><span>เซสชันที่ล็อกอินอยู่</span><b>{u.activeSessions}</b></div>
          <div className="kv"><span>เปิดคำใบ้ / เริ่มอินสแตนซ์</span><b>{u.hintsUsed} / {u.instancesStarted}</b></div>
          <div className="kv"><span>ยอมรับข้อกำหนด</span><b>{u.termsAcceptedAt ? `${dateTh(u.termsAcceptedAt)} (v${u.termsVersion}${u.termsVersion !== TERMS_VERSION ? ' ฉบับเก่า' : ''})` : 'ยังไม่เคย'}</b></div>
          {u.sharedIpUsers.length > 0 && (
            <div>
              <b>บัญชีอื่นที่ใช้ IP เดียวกัน</b>
              {u.sharedIpUsers.map((x) => <div className="act" key={`${x.id}-${x.ip}`}><div style={{ flex: 1 }}><p><b>{x.username}</b></p><small className="mono">{x.ip}</small></div></div>)}
            </div>
          )}
          <div>
            <b>อุปกรณ์ที่ล็อกอินอยู่</b>
            {u.sessions.length ? u.sessions.map((s) => (
              <div className="act" key={s.id}><div style={{ flex: 1 }}><p><b>{deviceName(s.userAgent)}</b></p><small>{s.ip ? `IP ${s.ip} · ` : ''}เริ่ม {ago(s.createdAt)}</small></div></div>
            )) : <p className="note">ไม่มีเซสชันที่ใช้งานอยู่</p>}
          </div>
          <div>
            <b>ประวัติเข้าสู่ระบบล่าสุด</b>
            {u.loginEvents.length ? u.loginEvents.map((e) => (
              <div className="act" key={e.id}>
                <div style={{ flex: 1 }}><p><b>{deviceName(e.userAgent)}</b></p><small>{e.ip ? `IP ${e.ip} · ` : ''}{ago(e.createdAt)}</small></div>
                <Chip kind={e.success ? 'easy' : 'dg'}>{e.success ? 'สำเร็จ' : e.reason === 'BANNED' ? 'ถูกระงับ' : 'รหัสผิด'}</Chip>
              </div>
            )) : <p className="note">ยังไม่มีประวัติ</p>}
          </div>
          <div>
            <label className="l" htmlFor="role">สิทธิ์</label>
            <select id="role" className="in" value={u.role} disabled={isMe} onChange={(e) => patch({ role: e.target.value }, 'เปลี่ยนสิทธิ์แล้ว')}>
              <option value="USER">ผู้เล่น</option><option value="ADMIN">ผู้ดูแล</option>
            </select>
            {isMe && <div className="help">เปลี่ยนสิทธิ์ของตัวเองไม่ได้</div>}
          </div>
          <div>
            <b>ด่านที่ผ่าน</b>
            {u.solves.length ? u.solves.map((s) => (
              <div className="act" key={s.id}><div style={{ flex: 1 }}><p><b>{s.title}</b></p><small>{ago(s.solvedAt)}</small></div><DiffChip d={s.difficulty} /><b className="mono">+{s.points}</b></div>
            )) : <p className="note">ยังไม่เคยผ่านด่าน</p>}
          </div>
          <div>
            <label className="l" htmlFor="npw">ตั้งรหัสผ่านใหม่ให้ผู้ใช้</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input id="npw" className="in" type="text" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="อย่างน้อย 8 ตัวอักษร" autoComplete="off" />
              <button className="btn gh" disabled={pw.length < 8} onClick={() => act(async () => { await api(`/admin/users/${id}/reset-password`, { method: 'POST', body: { newPassword: pw } }); setPw(''); }, 'รีเซ็ตรหัสผ่านแล้ว ผู้ใช้ต้องล็อกอินใหม่')}>ตั้งรหัส</button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn gh sm" disabled={!u.solves.length} onClick={() => confirm({ title: `ล้างผลทั้งหมดของ ${u.username}?`, body: 'คะแนนของผู้เล่นจะถูกคำนวณใหม่', ok: 'ล้างผล', danger: true, onOk: () => api(`/admin/users/${id}/solves`, { method: 'DELETE' }).then(() => { reload(); onChanged(); toast('ล้างผลแล้ว'); }) })}>ล้างผลทั้งหมด</button>
            <button className="btn dg out sm" disabled={isMe} onClick={() => confirm({ title: `ลบบัญชี ${u.username} ถาวร?`, body: 'ลบแล้วกู้คืนไม่ได้ ผลการผ่านด่านและเหรียญจะหายไปด้วย', ok: 'ลบบัญชี', danger: true, onOk: () => api(`/admin/users/${id}`, { method: 'DELETE' }).then(() => { onClose(); onChanged(); toast('ลบบัญชีแล้ว'); }) })}>ลบบัญชี</button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className={`btn ${u.isBanned ? 'gh' : 'dg out'}`} disabled={isMe} onClick={() => patch({ isBanned: !u.isBanned }, u.isBanned ? 'ปลดระงับแล้ว' : 'ระงับบัญชีแล้ว')}>{u.isBanned ? 'ปลดระงับบัญชี' : 'ระงับบัญชี'}</button>
          </div>
        </>
      )}
    </Drawer>
  );
}

export default function AdminUsers() {
  const { toast, confirm } = useToast();
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [banned, setBanned] = useState('all');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState({});
  const [open, setOpen] = useState(null);
  const search = useDebounced(q.trim());
  const { data, meta, loading, error, reload } = useFetch(`/admin/users${qs({ search, role, banned, page, limit: 20 })}`);
  const ids = Object.keys(sel).filter((k) => sel[k]).map(Number);

  const bulkBan = (ban) => confirm({
    title: `${ban ? 'ระงับ' : 'ปลดระงับ'} ${ids.length} บัญชี?`,
    body: ban ? 'ผู้เล่นเหล่านี้จะล็อกอินไม่ได้จนกว่าจะปลดระงับ' : 'ผู้เล่นเหล่านี้จะกลับมาล็อกอินได้',
    ok: `${ban ? 'ระงับ' : 'ปลดระงับ'} ${ids.length} บัญชี`, danger: ban,
    onOk: async () => {
      const targets = ids.filter((i) => i !== me.id);
      for (const i of targets) await api(`/admin/users/${i}`, { method: 'PATCH', body: { isBanned: ban } });
      setSel({}); reload(); toast(`${ban ? 'ระงับ' : 'ปลดระงับ'}แล้ว ${targets.length} บัญชี`);
    },
  });

  const exportCsv = () => {
    const rows = [['id', 'username', 'email', 'role', 'points', 'solves', 'banned', 'lastLoginIp', 'failedLogins'], ...data.map((u) => [u.id, u.username, u.email, u.role, u.points, u.solvesCount, u.isBanned, u.lastLoginIp ?? '', u.failedLogins])];
    const blob = new Blob(['﻿' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'users.csv'; a.click();
    URL.revokeObjectURL(a.href);
  };
  const resetPage = (fn) => (v) => { fn(v); setPage(1); };

  return (
    <>
      <div className="bar">
        <div className="search"><Search size={16} /><input className="field" placeholder="ค้นชื่อหรืออีเมล" value={q} onChange={(e) => resetPage(setQ)(e.target.value)} aria-label="ค้นหาผู้เล่น" /></div>
        <div className="seg">
          {[['all', 'ทั้งหมด'], ['false', 'ปกติ'], ['true', 'ถูกระงับ']].map(([k, t]) => <button key={k} className={banned === k ? 'on' : ''} onClick={() => resetPage(setBanned)(k)}>{t}</button>)}
        </div>
        <select className="sel" value={role} onChange={(e) => resetPage(setRole)(e.target.value)} aria-label="สิทธิ์">
          <option value="all">ทุกสิทธิ์</option><option value="USER">ผู้เล่น</option><option value="ADMIN">ผู้ดูแล</option>
        </select>
        <span className="grow" />
        <button className="btn gh" onClick={exportCsv} disabled={!data?.length}><Download size={16} />ส่งออกหน้านี้ (CSV)</button>
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : (
        <>
          <section className="card">
            {ids.length > 0 && (
              <div className="bulk">เลือกแล้ว {ids.length} คน<span className="grow" />
                <button className="btn gh sm" onClick={() => bulkBan(true)}>ระงับ</button>
                <button className="btn gh sm" onClick={() => bulkBan(false)}>ปลดระงับ</button>
                <button className="btn gh sm" onClick={() => setSel({})}>ยกเลิกการเลือก</button>
              </div>
            )}
            <div className="tw">
              <table>
                <thead><tr><th style={{ width: 36 }}><input type="checkbox" aria-label="เลือกทั้งหน้า" checked={data.length > 0 && data.every((u) => sel[u.id])} onChange={(e) => setSel(e.target.checked ? Object.fromEntries(data.map((u) => [u.id, true])) : {})} /></th><th>ผู้เล่น</th><th>สิทธิ์</th><th>คะแนน</th><th>ด่าน</th><th>ใช้งานล่าสุด</th><th>IP ล่าสุด</th><th>สถานะ</th></tr></thead>
                <tbody>
                  {data.length ? data.map((u) => (
                    <tr key={u.id} className={sel[u.id] ? 'sel' : ''} style={{ cursor: 'pointer' }} onClick={() => setOpen(u.id)}>
                      <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`เลือก ${u.username}`} checked={!!sel[u.id]} onChange={() => setSel({ ...sel, [u.id]: !sel[u.id] })} /></td>
                      <td><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Avatar name={u.username} avatar={u.avatar} id={u.id} size="sm" /><div style={{ lineHeight: 1.35 }}><b>{u.username}</b><div className="note">{u.email}</div></div></div></td>
                      <td><Chip kind={u.role === 'ADMIN' ? 'pr' : 'nu'}>{u.role === 'ADMIN' ? 'ผู้ดูแล' : 'ผู้เล่น'}</Chip></td>
                      <td className="mono">{fmt(u.points)}</td>
                      <td className="mono">{u.solvesCount}</td>
                      <td className="note">{ago(u.lastLoginAt)}</td>
                      <td className="mono note">{u.lastLoginIp || '—'}{u.failedLogins >= 3 && <span className="chip hard" style={{ marginLeft: 6 }} title="ล็อกอินผิดติดต่อกัน">ผิด {u.failedLogins}</span>}</td>
                      <td><Chip kind={u.isBanned ? 'dg' : 'easy'}>{u.isBanned ? 'ถูกระงับ' : 'ปกติ'}</Chip></td>
                    </tr>
                  )) : <tr><td colSpan={8} style={{ textAlign: 'center', padding: 36, color: 'var(--mu)' }}>ไม่พบผู้เล่นที่ตรงกัน</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 8 }}>
            <p className="note">ทั้งหมด {fmt(meta?.total)} คน คลิกแถวเพื่อดูรายละเอียดและจัดการบัญชี</p>
            {meta?.pages > 1 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button className="btn gh sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
                <span className="note">หน้า {page} / {meta.pages}</span>
                <button className="btn gh sm" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>ถัดไป</button>
              </div>
            )}
          </div>
        </>
      )}
      <UserDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </>
  );
}
