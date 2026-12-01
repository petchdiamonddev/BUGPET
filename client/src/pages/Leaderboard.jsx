import { useState } from 'react';
import { useFetch } from '../hooks.js';
import { useAuth } from '../auth.jsx';
import { LeaderRow, Loading, ErrorBox, Empty, PageHead } from '../components/ui.jsx';

export default function Leaderboard() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('all');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useFetch(`/leaderboard?period=${period}&page=${page}&limit=25`);
  const pick = (p) => { setPeriod(p); setPage(1); };
  return (
    <>
      <PageHead title="ตารางอันดับ" desc="คะแนนรวมจากทุกด่านที่ผ่าน เสมอกันดูจากคนที่ถึงคะแนนนั้นก่อน">
        <div className="seg">
          {[['all', 'ทั้งหมด'], ['week', 'สัปดาห์นี้']].map(([k, t]) => (
            <button key={k} className={period === k ? 'on' : ''} onClick={() => pick(k)}>{t}</button>
          ))}
        </div>
      </PageHead>
      {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : data.items.length === 0 ? (
        <Empty title="ยังไม่มีใครมีคะแนน" hint={period === 'week' ? 'สัปดาห์นี้ยังไม่มีใครผ่านด่าน' : 'เป็นคนแรกที่ผ่านด่านได้เลย'} />
      ) : (
        <>
          <section className="card"><div className="rows">{data.items.map((e) => <LeaderRow key={e.id} e={e} meId={user?.id} />)}</div></section>
          {data.pages > 1 && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center', marginTop: 16 }}>
              <button className="btn gh sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
              <span className="note">หน้า {page} / {data.pages}</span>
              <button className="btn gh sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>ถัดไป</button>
            </div>
          )}
        </>
      )}
    </>
  );
}
