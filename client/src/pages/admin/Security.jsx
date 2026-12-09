import { useState } from 'react';
import { useFetch } from '../../hooks.js';
import { qs } from '../../api.js';
import { Chip, Loading, ErrorBox, Empty } from '../../components/ui.jsx';
import { fmt, ago, dateTh } from '../../util.js';
import { deviceName } from '../../device.js';

const REASON = { UNKNOWN_USER: 'ไม่พบบัญชี', BAD_PASSWORD: 'รหัสผ่านผิด', BANNED: 'บัญชีถูกระงับ' };

function Events() {
  const [ok, setOk] = useState('');
  const [ip, setIp] = useState('');
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useFetch(`/admin/login-events${qs({ success: ok, ip: ip.trim(), page, limit: 20 })}`);
  return (
    <section className="card">
      <div className="h">ประวัติเข้าสู่ระบบทั้งระบบ
        <div className="seg">{[['', 'ทั้งหมด'], ['false', 'ล้มเหลว'], ['true', 'สำเร็จ']].map(([k, t]) => <button key={k} className={ok === k ? 'on' : ''} onClick={() => { setOk(k); setPage(1); }}>{t}</button>)}</div>
      </div>
      <div className="pad" style={{ paddingBottom: 0 }}>
        <input className="field" placeholder="กรองตาม IP" aria-label="กรองตาม IP" value={ip} onChange={(e) => { setIp(e.target.value); setPage(1); }} style={{ maxWidth: 260 }} />
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : data.length === 0 ? <Empty title="ไม่พบรายการ" hint="ลองเปลี่ยนตัวกรอง" /> : (
        <>
          {data.map((e) => (
            <div className="slot" key={e.id}>
              <div>
                <b>{e.user ? e.user.username : <span className="note">{e.identifier}</span>}</b>
                <span className="note"><span className="mono">{e.ip || '—'}</span> · {deviceName(e.userAgent)}</span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <Chip kind={e.success ? 'easy' : 'dg'}>{e.success ? 'สำเร็จ' : REASON[e.reason] || 'ล้มเหลว'}</Chip>
                <span className="note" title={dateTh(e.createdAt)}>{ago(e.createdAt)}</span>
              </div>
            </div>
          ))}
          {meta.pages > 1 && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center', padding: 14 }}>
              <button className="btn gh sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
              <span className="note">หน้า {page} / {meta.pages}</span>
              <button className="btn gh sm" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>ถัดไป</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default function Security() {
  const { data: s, loading, error, reload } = useFetch('/admin/security', []);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  return (
    <div className="stack">
      <div className="kpis">
        <div className="card kpi"><span>ล็อกอินล้มเหลว 24 ชม.</span><b>{fmt(s.failed24h)}</b><small style={{ color: 'var(--mu)' }}>7 วัน: {fmt(s.failed7d)}</small></div>
        <div className="card kpi"><span>ล็อกอินสำเร็จ 24 ชม.</span><b>{fmt(s.success24h)}</b><small style={{ color: 'var(--mu)' }}>7 วัน: {fmt(s.success7d)}</small></div>
        <div className="card kpi"><span>บัญชีที่ถูกระงับ</span><b>{fmt(s.banned)}</b></div>
        <div className="card kpi"><span>ยังไม่ยอมรับข้อกำหนด</span><b>{fmt(s.noConsent)}</b><small style={{ color: 'var(--mu)' }}>บัญชีเก่าก่อนมีระบบ</small></div>
      </div>
      <div className="cols">
        <section className="card">
          <div className="h">IP ที่ล็อกอินผิดบ่อย (7 วัน)</div>
          {s.failingIps.length ? s.failingIps.map((r) => <div className="slot" key={r.ip}><b className="mono">{r.ip}</b><Chip kind={r.count >= 10 ? 'dg' : 'nu'}>{r.count} ครั้ง</Chip></div>) : <p className="pad note">ไม่มี</p>}
        </section>
        <section className="card">
          <div className="h">IP ที่มีหลายบัญชี (7 วัน)<small>อาจเป็นเครือข่ายร่วม เช่นห้องเรียน</small></div>
          {s.sharedIps.length ? s.sharedIps.map((r) => (
            <div className="slot" key={r.ip}><div><b className="mono">{r.ip}</b><span className="note">{r.users.map((u) => u.username).join(', ')}</span></div><Chip kind="nu">{r.users.length} บัญชี</Chip></div>
          )) : <p className="pad note">ไม่พบ</p>}
        </section>
      </div>
      <section className="card">
        <div className="h">บัญชีที่ล็อกอินผิดติดต่อกัน (3 ครั้งขึ้นไป)</div>
        {s.atRiskUsers.length ? s.atRiskUsers.map((u) => <div className="slot" key={u.id}><div><b>{u.username}</b><span className="note">เข้าสำเร็จล่าสุด {ago(u.lastLoginAt)}</span></div><Chip kind="dg">{u.failedLogins} ครั้ง</Chip></div>) : <p className="pad note">ไม่มี</p>}
      </section>
      <Events />
      <p className="note">ประวัติเข้าสู่ระบบเก็บ 90 วันแล้วลบอัตโนมัติ การเปิดดูข้อมูลผู้ใช้รายคนถูกบันทึกในบันทึกการทำงาน</p>
    </div>
  );
}
