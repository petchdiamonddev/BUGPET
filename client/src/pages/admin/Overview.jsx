import { Link } from 'react-router-dom';
import { Trophy, Award } from 'lucide-react';
import { useFetch } from '../../hooks.js';
import { Loading, ErrorBox } from '../../components/ui.jsx';
import { fmt, ago } from '../../util.js';

export default function Overview() {
  const s = useFetch('/admin/stats');
  const labs = useFetch('/admin/labs');
  const act = useFetch('/leaderboard/activity?limit=6');
  if (s.loading) return <Loading />;
  if (s.error) return <ErrorBox error={s.error} retry={s.reload} />;
  const d = s.data;
  const top = [...(labs.data || [])].sort((a, b) => b.solvesCount - a.solvesCount).slice(0, 5);
  return (
    <>
      <div className="kpis">
        <div className="card kpi"><span>ผู้เล่นทั้งหมด</span><b>{fmt(d.totalUsers)}</b></div>
        <div className="card kpi"><span>ด่านที่เปิดอยู่</span><b>{fmt(d.activeLabs)}</b><small style={{ color: 'var(--mu)' }}>จากทั้งหมด {fmt(d.totalLabs)}</small></div>
        <div className="card kpi"><span>การพิชิตด่าน</span><b>{fmt(d.totalSolves)}</b></div>
        <div className="card kpi"><span>บัญชีที่ถูกระงับ</span><b>{fmt(d.bannedUsers)}</b>{d.bannedUsers > 0 && <small className="dn"><Link to="/admin/users">ดูรายชื่อ</Link></small>}</div>
      </div>
      <div className="two" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <section className="card">
          <div className="h">ด่านที่ผู้เล่นผ่านมากสุด<Link to="/admin/labs" style={{ color: 'var(--pr)', fontWeight: 500 }}>จัดการด่าน</Link></div>
          {labs.loading ? <div className="pad note">กำลังโหลด…</div> : top.length ? top.map((l) => (
            <div className="slot" key={l.id}><b style={{ fontWeight: 500 }}>{l.title}</b><span className="mono">{fmt(l.solvesCount)} คน</span></div>
          )) : <div className="pad note">ยังไม่มีด่าน <Link to="/admin/labs/new" style={{ color: 'var(--pr)' }}>สร้างด่านแรก</Link></div>}
        </section>
        <section className="card">
          <div className="h">กิจกรรมล่าสุด</div>
          <div style={{ padding: '4px 18px' }}>
            {act.data?.length ? act.data.map((a, i) => (
              <div className="act" key={i}>
                <span className="ic">{a.type === 'BADGE' ? <Award size={14} /> : <Trophy size={14} />}</span>
                <div><p><b>{a.user.username}</b> {a.type === 'BADGE' ? <>ได้เหรียญ <b>{a.data.name}</b></> : <>ผ่านด่าน <b>{a.data.title}</b></>}</p><small>{ago(a.timestamp)}</small></div>
              </div>
            )) : <p className="note" style={{ padding: '14px 0' }}>{act.loading ? 'กำลังโหลด…' : 'ยังไม่มีกิจกรรม'}</p>}
          </div>
        </section>
      </div>
    </>
  );
}
