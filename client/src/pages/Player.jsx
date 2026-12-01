import { Link, useParams } from 'react-router-dom';
import { useFetch } from '../hooks.js';
import { Avatar, DiffChip, BadgeIcon, LevelBar, tierClass, Loading, ErrorBox } from '../components/ui.jsx';
import { fmt, ago, dateTh } from '../util.js';

export default function Player() {
  const { id } = useParams();
  const { data: p, loading, error, reload } = useFetch(`/leaderboard/profile/${id}`, []);
  if (loading) return <Loading />;
  if (error) return error.status === 404
    ? <div className="card pad" style={{ textAlign: 'center', padding: 40 }}><b>ไม่พบผู้เล่นนี้</b><p className="note">บัญชีอาจถูกลบหรือถูกระงับ</p><Link className="btn gh sm" to="/leaderboard">กลับไปตารางอันดับ</Link></div>
    : <ErrorBox error={error} retry={reload} />;
  return (
    <>
      <nav className="crumb"><Link to="/leaderboard">ตารางอันดับ</Link><span>/</span><b style={{ color: 'var(--ink)' }}>{p.username}</b></nav>
      <div className="ph">
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Avatar name={p.username} size="lg" />
          <div><h1>{p.username}</h1><p style={{ margin: 0 }}>{p.bio || 'ยังไม่ได้เขียนแนะนำตัว'}<br />เข้าร่วมเมื่อ {dateTh(p.createdAt)}</p></div>
        </div>
      </div>
      <div className="kpis">
        <div className="card kpi"><span>คะแนนสะสม</span><b>{fmt(p.points)}</b></div>
        <div className="card kpi"><span>อันดับ</span><b>#{p.rank}</b><small style={{ color: 'var(--mu)' }}>จาก {fmt(p.totalPlayers)} คน</small></div>
        <div className="card kpi"><span>ด่านที่ผ่าน</span><b>{p.solvesCount}</b></div>
        <div className="card kpi"><span>เหรียญ</span><b>{p.badgesCount}</b></div>
      </div>
      <section className="card pad"><LevelBar level={p.level} /></section>
      <section className="card" style={{ marginTop: 16 }}>
        <div className="h">ด่านที่ผ่านล่าสุด</div>
        {p.recentSolves.length ? p.recentSolves.map((s) => (
          <div className="slot" key={s.labId}>
            <div><Link to={`/labs/${s.labId}`}><b>{s.title}</b></Link><span className="note">{ago(s.solvedAt)}</span></div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><DiffChip d={s.difficulty} /><b className="mono">+{s.points}</b></div>
          </div>
        )) : <p className="pad note">ยังไม่เคยผ่านด่านไหน</p>}
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <div className="h">เหรียญที่ครอบครอง</div>
        <div className="pad" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {p.badges.length ? p.badges.map((b) => <span key={b.id} className={`med ${tierClass(b.tier)}`} title={b.name}><BadgeIcon name={b.icon} /></span>) : <span className="note">ยังไม่มีเหรียญ</span>}
        </div>
      </section>
    </>
  );
}
