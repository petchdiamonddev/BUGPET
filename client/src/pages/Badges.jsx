import { useFetch } from '../hooks.js';
import { useAuth } from '../auth.jsx';
import { BadgeCard, Loading, ErrorBox, PageHead } from '../components/ui.jsx';

export default function Badges() {
  const { user } = useAuth();
  const all = useFetch('/leaderboard/badges');
  const mine = useFetch(user ? '/leaderboard/me' : null, [user?.points]);
  const got = new Set((mine.data?.badges || []).map((b) => b.id));
  return (
    <>
      <PageHead title="เหรียญรางวัล" desc={user && mine.data ? `ปลดล็อกแล้ว ${got.size} จาก ${all.data?.length ?? '–'} เหรียญ` : 'เก็บเหรียญจากการพิชิตด่าน และรับคะแนนโบนัสเมื่อปลดล็อก'} />
      {all.loading ? <Loading /> : all.error ? <ErrorBox error={all.error} retry={all.reload} /> : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))' }}>
          {all.data.map((b) => <BadgeCard key={b.id} b={b} got={got.has(b.id)} />)}
        </div>
      )}
    </>
  );
}
