import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Award } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useFetch } from '../hooks.js';
import { LabLane, Timetable, LeaderRow, LevelBar, ErrorBox, Loading, BadgeIcon, tierClass } from '../components/ui.jsx';
import Light from '../components/Light.jsx';
import { clock } from '../instance.jsx';
import { fmt, ago } from '../util.js';

// /api/labs ตอบเป็น { labs, tags, total, counts } ไม่ใช่อาร์เรย์ตรงๆ
const labsOf = (r) => r.data?.labs || [];

function Skeleton({ n = 4 }) {
  return <div role="status" aria-label="กำลังโหลด">{Array.from({ length: n }, (_, i) => <div className="skel" key={i} />)}</div>;
}

function Stage({ title, sub, labs, loading, error, reload, showNext }) {
  const nextId = showNext ? labs.find((l) => !l.isSolved)?.id : null;
  return (
    <section className="card stage" aria-labelledby="stage-t">
      <div><h2 id="stage-t">{title}</h2><p className="sub">{sub}</p></div>
      {loading ? <Skeleton /> : error ? <ErrorBox error={error} retry={reload} /> : labs.length ? (
        <div className="lanes">{labs.slice(0, 4).map((l) => <LabLane key={l.id} lab={l} compact next={l.id === nextId} />)}</div>
      ) : <p className="note">ยังไม่มีด่านที่เปิดให้เล่น</p>}
    </section>
  );
}

function Rail({ meId }) {
  const lb = useFetch('/leaderboard?limit=5');
  const act = useFetch('/leaderboard/activity?limit=5');
  return (
    <aside className="stack">
      <section className="card">
        <div className="h">อันดับ<Link to="/leaderboard" style={{ color: 'var(--pr2)', fontWeight: 500 }}>ดูทั้งหมด</Link></div>
        {lb.loading ? <div className="pad note">กำลังโหลด…</div> : lb.error ? <div className="pad note">โหลดอันดับไม่ได้</div> : lb.data.items.length === 0 ? (
          <div className="pad note">ยังไม่มีใครมีคะแนน เป็นคนแรกได้เลย</div>
        ) : <div className="rows">{lb.data.items.map((e) => <LeaderRow key={e.id} e={e} meId={meId} />)}</div>}
      </section>
      <section className="card">
        <div className="h">กิจกรรมล่าสุด</div>
        <div style={{ padding: '4px 22px' }}>
          {act.data?.length ? act.data.map((a, i) => (
            <div className="act" key={i}>
              <span className="ic">{a.type === 'BADGE' ? <Award size={15} /> : <Trophy size={15} />}</span>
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
  const labsR = useFetch('/labs', [user.id]);
  const me = useFetch('/leaderboard/me', [user.points]);
  const labs = labsOf(labsR);
  const p = me.data;
  const todo = labs.filter((l) => !l.isSolved);
  return (
    <>
      <div className="bleed">
        <Light className="lit" />
        <div className="wrap hero">
          <div>
            <h1 className="sm">สวัสดี {user.username} วันนี้จะเจาะด่านไหนต่อ</h1>
            <div className="l" style={{ maxWidth: '40ch' }}>
              {p ? (
                <>
                  <p>{fmt(p.points)} คะแนน อันดับ #{p.rank} จาก {fmt(p.totalPlayers)} คน ผ่านแล้ว {p.solvesCount} ด่าน</p>
                  <div style={{ marginTop: 14 }}><LevelBar level={p.level} /></div>
                </>
              ) : <p>กำลังโหลดความคืบหน้า…</p>}
            </div>
            <div className="acts">
              <Link className="btn pr" to={todo[0] ? `/labs/${todo[0].id}` : '/labs'}>{todo[0] ? 'เริ่มด่านถัดไป' : 'ดูด่านทั้งหมด'}</Link>
              <Link className="btn gh" to="/leaderboard">ดูอันดับ</Link>
            </div>
          </div>
          <Stage title="ด่านที่แนะนำตอนนี้" sub={labsR.loading ? 'กำลังโหลด…' : todo.length ? `เหลืออีก ${todo.length} ด่านที่ยังไม่ผ่าน` : 'ผ่านครบทุกด่านที่เปิดอยู่แล้ว'} labs={todo} loading={labsR.loading} error={labsR.error} reload={labsR.reload} showNext />
        </div>
      </div>
      <div className="cols">
        <div>
          <div className="sh"><h2>ด่านทั้งหมด</h2><Link to="/labs">ดูทั้งหมด</Link></div>
          {labsR.loading ? <Skeleton n={5} /> : labsR.error ? <ErrorBox error={labsR.error} retry={labsR.reload} /> : <Timetable labs={labs} showNext />}
          {p?.badges?.length > 0 && (
            <section className="card" style={{ marginTop: 28 }}>
              <div className="h">เหรียญของคุณ<Link to="/badges" style={{ color: 'var(--pr2)', fontWeight: 500 }}>ดูทั้งหมด</Link></div>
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

const TABS = [
  ['เปิดด่าน', 'ได้ที่อยู่ของระบบจำลอง พร้อมนาฬิกานับถอยหลัง'],
  ['ขอคำใบ้เมื่อติด', 'เปิดได้ทีละข้อ ทุกข้อที่เปิดหักคะแนนด่านนั้น 10%'],
  ['ส่ง flag', 'ถูกต้องแล้วได้คะแนน เลเวลขึ้นเอง'],
];

function How({ lab }) {
  const [i, setI] = useState(0);
  const pts = lab?.points ?? 100;
  const key = (e, n) => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const k = (n + d + TABS.length) % TABS.length;
    setI(k);
    document.getElementById(`tab-${k}`)?.focus();
  };
  return (
    <div className="switch">
      <div className="tabs" role="tablist" aria-label="ขั้นตอนการเล่น">
        {TABS.map(([t, d], n) => (
          <button key={t} id={`tab-${n}`} className="tab" role="tab" aria-selected={i === n} aria-controls={`pane-${n}`} tabIndex={i === n ? 0 : -1} onClick={() => setI(n)} onKeyDown={(e) => key(e, n)}>
            <b>{t}</b><span>{d}</span>
          </button>
        ))}
      </div>
      <div className="screen">
        <div className="pane" role="tabpanel" id="pane-0" aria-labelledby="tab-0" hidden={i !== 0}>
          <div className="prow"><div><b>{lab?.title || 'ด่านตัวอย่าง'}</b><br /><small>ตัวอย่างหน้าจอหลังกดเริ่ม</small></div><span className="chip te"><span className="dot" />กำลังรัน</span></div>
          <div className="url">http://localhost:8001</div>
          <div className="prow"><small>เวลาที่เหลือ</small><span className="fig" style={{ fontSize: 34, color: 'var(--pr)' }}>{clock((lab?.timeoutMin || 45) * 60)}</span></div>
        </div>
        <div className="pane" role="tabpanel" id="pane-1" aria-labelledby="tab-1" hidden={i !== 1}>
          {[0, 1, 2, 3].map((n) => (
            <div className="prow" key={n}><b>{n === 0 ? 'ยังไม่เปิดคำใบ้' : `เปิด ${n} ข้อ`}</b><span className="fig" style={{ fontSize: 30 }}>{n ? <><s>{pts}</s> {Math.round(pts * (1 - 0.1 * n))}</> : pts}</span></div>
          ))}
        </div>
        <div className="pane" role="tabpanel" id="pane-2" aria-labelledby="tab-2" hidden={i !== 2}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><input className="in mono" value="PETBUG{...}" disabled aria-label="ตัวอย่างช่อง flag" /><span className="chip easy">ถูกต้อง</span></div>
          <div className="prow"><b>ได้รับ</b><span className="fig" style={{ fontSize: 34 }}>+{pts}</span></div>
          <div className="prow"><small>ความคืบหน้าสู่เลเวลถัดไป</small><span className="chip pr">เลเวลขึ้นเอง</span></div>
        </div>
      </div>
    </div>
  );
}

function Landing() {
  const labsR = useFetch('/labs');
  const stats = useFetch('/leaderboard/stats');
  const top = useFetch('/leaderboard?limit=6');
  const labs = labsOf(labsR);
  const total = labs.reduce((a, l) => a + l.points, 0);
  const players = top.data?.items || [];
  const max = Math.max(1, ...players.map((e) => e.points));
  return (
    <div className="land">
      <div className="bleed">
        <Light className="lit" />
        <div className="wrap hero">
          <div>
            <h1>เจาะให้เป็น ก่อนที่คนอื่นจะเจาะ</h1>
            <p className="l">ฝึกหาช่องโหว่เว็บจริงในห้องแล็บของคุณเอง เปิดด่านได้ใน 1 คลิก ติดตรงไหนขอคำใบ้ได้ ส่ง flag แล้วนับคะแนนทันที</p>
            <div className="acts">
              <Link className="btn pr" to="/register">เริ่มเล่นฟรี</Link>
              <Link className="btn gh" to="/labs">ดูด่านทั้งหมด</Link>
            </div>
            {stats.data && <p className="note" style={{ marginTop: 16 }}>เปิดให้เล่น {fmt(stats.data.totalLabs)} ด่าน มีผู้เล่น {fmt(stats.data.totalUsers)} คน</p>}
          </div>
          <Stage title="ด่านที่เปิดให้เล่น" sub="เรียงจากง่ายไปยาก กดเพื่อดูโจทย์ได้เลยโดยไม่ต้องสมัคร" labs={labs} loading={labsR.loading} error={labsR.error} reload={labsR.reload} />
        </div>
      </div>

      <section aria-labelledby="h-how">
        <div className="sec-h"><h2 id="h-how">เล่นจบใน 3 ขั้น</h2><p>แต่ละขั้นมีหน้าจอของตัวเอง กดเลือกเพื่อดูว่าหน้าตาเป็นอย่างไร</p></div>
        <How lab={labs[0]} />
      </section>

      <section aria-labelledby="h-labs">
        <div className="sec-h"><h2 id="h-labs">ด่านทั้งหมด</h2><p>เรียงจากง่ายไปยาก ผ่านด่านได้ตั้งแต่ 100 ถึง 300 คะแนน</p></div>
        {labsR.loading ? <Skeleton n={5} /> : labsR.error ? <ErrorBox error={labsR.error} retry={labsR.reload} /> : <Timetable labs={labs} />}
      </section>

      <section className="bleed sun" aria-labelledby="h-sun" style={{ marginTop: 0 }}>
        <Light className="litl" />
        <div className="wrap grid2">
          <div>
            <div className="big">{labsR.loading ? '…' : fmt(total)}</div>
            <h2 id="h-sun">คะแนนรวมจากทุกด่าน</h2>
            <p className="cap">เก็บครบทุกด่านโดยไม่เปิดคำใบ้ได้เท่านี้ ทุกคำใบ้ที่เปิดหักไป 10% ของด่านนั้น</p>
          </div>
          <div className="card pad" style={{ display: 'grid' }}>
            <b style={{ fontWeight: 500 }}>อันดับผู้เล่น</b>
            {top.loading ? <Skeleton n={3} /> : top.error ? <ErrorBox error={top.error} retry={top.reload} /> : players.length ? (
              <div className="bars" role="list">
                {players.map((e) => (
                  <div className="bc" role="listitem" key={e.id}><b>{fmt(e.points)}</b><i style={{ '--h': Math.max(e.points / max, 0.015) }} /><span>{e.username}</span></div>
                ))}
              </div>
            ) : <div className="state"><b>ยังไม่มีใครมีคะแนน</b><p>เป็นคนแรกบนตารางได้เลย</p></div>}
          </div>
        </div>
      </section>

      <section className="close" aria-labelledby="h-close">
        <div className="sec-h" style={{ margin: 0 }}>
          <h2 id="h-close">ด่านแรกใช้เวลาไม่ถึง 10 นาที</h2>
          <p>ไม่ต้องติดตั้งอะไร ระบบจำลองเปิดให้ในเบราว์เซอร์ สมัครฟรีแล้วเริ่มได้เลย</p>
          <div><Link className="btn gh" to="/register">สมัครฟรี</Link></div>
        </div>
        {labs[0] && <div className="card pad"><div className="lanes"><LabLane lab={labs[0]} compact /></div></div>}
      </section>
    </div>
  );
}

export default function Home() {
  const { user, ready } = useAuth();
  if (!ready) return <Loading />;
  return user ? <Dashboard user={user} /> : <Landing />;
}
