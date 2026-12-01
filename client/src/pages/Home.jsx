import { Link } from 'react-router-dom';
import { ChevronRight, Trophy, Award } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useFetch } from '../hooks.js';
import { LabCard, LeaderRow, Loading, ErrorBox, Avatar, BadgeIcon, tierClass } from '../components/ui.jsx';
import { fmt, ago } from '../util.js';

function Rail({ meId }) {
  const lb = useFetch('/leaderboard?limit=5');
  const act = useFetch('/leaderboard/activity?limit=5');
  return (
    <aside className="stack">
      <section className="card">
        <div className="h">อันดับ<Link to="/leaderboard" style={{ color: 'var(--pr)', fontWeight: 500 }}>ดูทั้งหมด</Link></div>
        {lb.loading ? <div className="pad note">กำลังโหลด…</div> : lb.error ? <div className="pad note">โหลดอันดับไม่ได้</div> : lb.data.items.length === 0 ? (
          <div className="pad note">ยังไม่มีใครมีคะแนน เป็นคนแรกได้เลย</div>
        ) : <div className="rows">{lb.data.items.map((e) => <LeaderRow key={e.id} e={e} meId={meId} />)}</div>}
      </section>
      <section className="card">
        <div className="h">กิจกรรมล่าสุด</div>
        <div style={{ padding: '4px 18px' }}>
          {act.data?.length ? act.data.map((a, i) => (
            <div className="act" key={i}>
              <span className="ic">{a.type === 'BADGE' ? <Award size={14} /> : <Trophy size={14} />}</span>
              <div>
                <p><b>{a.user.username}</b> {a.type === 'BADGE' ? <>ได้เหรียญ <b>{a.data.name}</b></> : <>ผ่านด่าน <b>{a.data.title}</b></>}</p>
                <small>{ago(a.timestamp)}{a.type === 'SOLVE' ? `, ได้ +${a.data.points} คะแนน` : ''}</small>
              </div>
            </div>
          )) : <p className="note" style={{ padding: '14px 0' }}>{act.loading ? 'กำลังโหลด…' : 'ยังไม่มีกิจกรรม'}</p>}
        </div>
      </section>
    </aside>
  );
}

function Dashboard({ user }) {
  const labs = useFetch('/labs', [user.id]);
  const me = useFetch('/leaderboard/me', [user.points]);
  const todo = (labs.data || []).filter((l) => !l.isSolved);
  const next = todo[0];
  const p = me.data;
  return (
    <>
      <section className="card hero">
        <div>
          <h1>สวัสดี {user.username} วันนี้จะเจาะด่านไหนต่อ</h1>
          <p className="l">
            {p ? <>คุณมี {fmt(p.points)} คะแนน อันดับ #{p.rank} จาก {fmt(p.totalPlayers)} คน ผ่านแล้ว {p.solvesCount} ด่าน</> : 'กำลังโหลดความคืบหน้า…'}
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
            <Link className="btn pr" to="/labs">เลือกด่านใหม่</Link>
            <Link className="btn gh" to="/leaderboard">ดูอันดับ</Link>
          </div>
        </div>
        <div className="cont">
          {next ? (
            <>
              <div className="top"><b>ด่านถัดไปที่แนะนำ</b><span className={`chip ${next.difficulty.toLowerCase()}`}>+{next.points}</span></div>
              <div><h3 style={{ fontSize: 17 }}>{next.title}</h3><p className="note" style={{ marginTop: 2 }}>{next.shortDescription}</p></div>
              <Link className="btn pr" to={`/labs/${next.id}`}>เริ่มด่านนี้</Link>
            </>
          ) : labs.loading ? <div className="note">กำลังโหลด…</div> : (
            <><b>ผ่านครบทุกด่านที่เปิดอยู่แล้ว</b><p className="note">รอผู้ดูแลเพิ่มด่านใหม่ หรือกลับไปดูอันดับของคุณ</p></>
          )}
        </div>
      </section>
      <div className="cols">
        <div>
          <div className="sh"><h2>ด่านที่ยังไม่ผ่าน</h2><Link to="/labs">ดูทั้งหมด</Link></div>
          {labs.loading ? <Loading /> : labs.error ? <ErrorBox error={labs.error} retry={labs.reload} /> : todo.length ? (
            <div className="grid">{todo.slice(0, 4).map((l) => <LabCard key={l.id} lab={l} />)}</div>
          ) : <div className="card pad note">ไม่มีด่านค้างอยู่</div>}
          {p?.badges?.length > 0 && (
            <section className="card" style={{ marginTop: 20 }}>
              <div className="h">เหรียญของคุณ<Link to="/badges" style={{ color: 'var(--pr)', fontWeight: 500 }}>ดูทั้งหมด</Link></div>
              <div className="pad" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {p.badges.map((b) => <span key={b.id} className={`med ${tierClass(b.tier)}`} title={b.name}><BadgeIcon name={b.icon} /></span>)}
              </div>
            </section>
          )}
        </div>
        <Rail meId={user.id} />
      </div>
    </>
  );
}

function Landing() {
  const labs = useFetch('/labs');
  const stats = useFetch('/leaderboard/stats');
  return (
    <div className="land">
      <section className="card hero">
        <div>
          <h1>ฝึกเจาะเว็บจริง ในห้องแล็บที่ปลอดภัย</h1>
          <p className="l">เลือกด่าน หาช่องโหว่ ส่ง flag แล้วเก็บคะแนนขึ้นตารางอันดับ ทุกด่านมีโจทย์และเป้าหมายชัดเจน เริ่มจากระดับง่ายได้เลย</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
            <Link className="btn pr" to="/register">เริ่มเล่นฟรี</Link>
            <Link className="btn gh" to="/labs">ดูด่านทั้งหมด</Link>
          </div>
          {stats.data && <p className="note" style={{ marginTop: 14 }}>เปิดให้เล่น {fmt(stats.data.totalLabs)} ด่าน มีผู้เล่น {fmt(stats.data.totalUsers)} คน</p>}
        </div>
        <div className="cont" aria-label="ตัวอย่างช่องโหว่ SQL Injection">
          <b>ช่องโหว่ทำงานอย่างไร (ตัวอย่าง SQL Injection)</b>
          <div className="flow">
            <div className="s"><b>คุณส่ง</b>ข้อความในช่องค้นหา</div>
            <span className="ar"><ChevronRight size={16} /></span>
            <div className="s x"><b>เซิร์ฟเวอร์</b>ต่อเป็นคำสั่ง SQL โดยไม่กรอง</div>
            <span className="ar"><ChevronRight size={16} /></span>
            <div className="s"><b>ฐานข้อมูล</b>รันคำสั่งที่คุณแทรก</div>
          </div>
          <p className="note">ทุกด่านมีคำอธิบายแบบนี้ ให้เข้าใจว่าช่องโหว่เกิดจากโค้ดตรงไหน ก่อนลงมือเจาะ</p>
        </div>
      </section>
      <section className="three">
        {[['01', 'เลือกด่าน', 'ตั้งแต่ระดับง่ายถึงยาก ผ่านแล้วได้ 100–300 คะแนน'], ['02', 'หาช่องโหว่', 'อ่านโจทย์ ลองเจาะ และใช้คำใบ้เมื่อติด'], ['03', 'ส่ง flag', 'ได้คะแนน เหรียญ และไต่อันดับทันที']].map(([n, t, d]) => (
          <div key={n}><span className="n">{n}</span><h3 style={{ margin: '4px 0' }}>{t}</h3><p className="note">{d}</p></div>
        ))}
      </section>
      <section>
        <div className="sh"><h2>ตัวอย่างด่าน</h2><Link to="/labs">ดูทั้งหมด</Link></div>
        {labs.loading ? <Loading /> : labs.error ? <ErrorBox error={labs.error} retry={labs.reload} /> : <div className="grid">{labs.data.slice(0, 3).map((l) => <LabCard key={l.id} lab={l} />)}</div>}
      </section>
    </div>
  );
}

export default function Home() {
  const { user, ready } = useAuth();
  if (!ready) return <Loading />;
  return user ? <Dashboard user={user} /> : <Landing />;
}
