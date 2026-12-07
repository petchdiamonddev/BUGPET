import { useState } from 'react';
import { Search } from 'lucide-react';
import { useFetch, useDebounced } from '../hooks.js';
import { qs } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Timetable, Loading, ErrorBox, Empty, PageHead } from '../components/ui.jsx';

export default function Labs() {
  const { user } = useAuth();
  const [status, setStatus] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [sort, setSort] = useState('default');
  const [q, setQ] = useState('');
  const search = useDebounced(q.trim());
  const { data, loading, error, reload } = useFetch(
    `/labs${qs({ status: user ? status : 'all', difficulty, sort, search })}`,
    [user?.id]
  );
  const reset = () => { setStatus('all'); setDifficulty('all'); setSort('default'); setQ(''); };
  // /api/labs ตอบเป็น { labs, total, counts, tags }
  const labs = data?.labs || [];
  const solved = labs.filter((l) => l.isSolved).length;
  return (
    <>
      <PageHead title="ด่านทดสอบ" desc={user && data ? `ผ่านแล้ว ${solved} จาก ${labs.length} ด่านที่แสดง` : 'เลือกด่านที่อยากลอง แล้วส่ง flag เมื่อหาเจอ'} />
      <div className="bar">
        {user && (
          <div className="seg">
            {[['all', 'ทั้งหมด'], ['unsolved', 'ยังไม่ผ่าน'], ['solved', 'ผ่านแล้ว']].map(([k, t]) => (
              <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{t}</button>
            ))}
          </div>
        )}
        <div className="search">
          <Search size={16} />
          <input className="field" placeholder="ค้นชื่อด่านหรือเทคนิค เช่น SQLi" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหาด่าน" />
        </div>
        <select className="sel" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="ระดับ">
          <option value="all">ทุกระดับ</option><option value="EASY">ง่าย</option><option value="MEDIUM">ปานกลาง</option><option value="HARD">ยาก</option>
        </select>
        <span className="grow" />
        <select className="sel" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="เรียงตาม">
          <option value="default">เรียง: แนะนำ</option><option value="newest">ใหม่สุด</option><option value="points">คะแนนมาก</option><option value="difficulty">ยากสุด</option>
        </select>
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : labs.length ? (
        <>
          <p className="note" style={{ marginBottom: 10 }}>พบ {labs.length} ด่าน</p>
          <Timetable labs={labs} grouped={sort === 'default' || sort === 'difficulty'} showNext={!!user && status !== 'solved'} />
        </>
      ) : (
        <Empty title="ไม่พบด่านที่ตรงกับตัวกรอง" hint="ลองค้นเทคนิคอื่น เช่น IDOR หรือ XSS">
          <button className="btn gh sm" style={{ marginTop: 12 }} onClick={reset}>ล้างตัวกรอง</button>
        </Empty>
      )}
    </>
  );
}
