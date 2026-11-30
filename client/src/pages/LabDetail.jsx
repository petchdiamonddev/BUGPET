import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFetch } from '../hooks.js';
import { DiffChip, BadgeIcon, tierClass, Loading, ErrorBox, useToast } from '../components/ui.jsx';
import { fmt, dateTh } from '../util.js';

export default function LabDetail() {
  const { id } = useParams();
  const { user, patchUser } = useAuth();
  const { toast } = useToast();
  const { data: lab, loading, error, reload } = useFetch(`/labs/${id}`, [user?.id]);
  const [flag, setFlag] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const submit = async (e) => {
    e.preventDefault();
    if (!flag.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await api(`/solves/labs/${lab.id}/submit`, { method: 'POST', body: { flag: flag.trim() } });
      setResult(r);
      patchUser({ points: r.totalPoints });
      setFlag('');
      reload();
    } catch (err) {
      if (err.code === 'WRONG_FLAG') setResult({ isCorrect: false, message: err.message });
      else if (err.code === 'ALREADY_SOLVED') { reload(); toast('คุณผ่านด่านนี้แล้ว'); }
      else if (err.status === 429) setResult({ isCorrect: false, message: 'ส่งถี่เกินไป รอสักครู่แล้วลองใหม่' });
      else setResult({ isCorrect: false, message: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <nav className="crumb"><Link to="/labs">ด่านทดสอบ</Link><span>/</span><b style={{ color: 'var(--ink)' }}>{lab.title}</b></nav>
      <div className="ph">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <h1>{lab.title}</h1><DiffChip d={lab.difficulty} />
        </div>
        <b className="mono" style={{ fontSize: 22, color: 'var(--pr)' }}>+{lab.points}</b>
      </div>
      <div className="cols d" style={{ marginTop: 0 }}>
        <section className="card">
          <div className="sec">
            <h2>โจทย์</h2>
            <p style={{ whiteSpace: 'pre-line' }}>{lab.description}</p>
          </div>
          <div className="sec">
            <h2>ข้อมูลด่าน</h2>
            <div className="kv"><span>เวลาแนะนำ</span><b>~{lab.timeoutMin} นาที</b></div>
            <div className="kv"><span>คนผ่านด่านนี้</span><b>{fmt(lab.solvesCount)} คน</b></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {lab.tags.map((t) => <span key={t} className="tag">{t}</span>)}
            </div>
          </div>
        </section>
        <aside className="stack">
          <section className="card">
            <div className="h">ส่ง flag{lab.isSolved && <span className="chip easy"><Check size={12} />ผ่านแล้ว</span>}</div>
            {!user ? (
              <div className="pad stack">
                <p className="note">เข้าสู่ระบบก่อนจึงจะส่ง flag และเก็บคะแนนได้</p>
                <Link className="btn pr" to="/login" state={{ from: `/labs/${lab.id}` }}>เข้าสู่ระบบ</Link>
              </div>
            ) : lab.isSolved ? (
              <div className="pad"><p>คุณผ่านด่านนี้แล้วเมื่อ {dateTh(lab.solvedAt)}</p><p className="note">คะแนนถูกนับไปแล้ว ส่งซ้ำไม่ได้</p></div>
            ) : (
              <form className="pad stack" onSubmit={submit}>
                <div>
                  <label className="l" htmlFor="flag">Flag</label>
                  <input id="flag" className="in mono" placeholder="PETBUG{…}" autoComplete="off" value={flag} onChange={(e) => setFlag(e.target.value)} />
                </div>
                <button className="btn pr" disabled={busy || !flag.trim()}>{busy ? 'กำลังตรวจ…' : 'ตรวจคำตอบ'}</button>
                {result && !result.isCorrect && <div className="err" role="alert">{result.message}</div>}
              </form>
            )}
          </section>
          {result?.isCorrect && (
            <section className="card" style={{ borderColor: 'var(--ez)' }}>
              <div className="h" style={{ color: 'var(--ezt)' }}>{result.isFirstBlood ? 'First Blood! ' : ''}พิชิตด่านสำเร็จ</div>
              <div className="pad stack">
                <div className="kv" style={{ padding: 0 }}><span>คะแนนที่ได้</span><b>+{result.earnedPoints}{result.bonusPoints ? ` (โบนัส +${result.bonusPoints})` : ''}</b></div>
                <div className="kv" style={{ padding: 0 }}><span>คะแนนรวม</span><b>{fmt(result.totalPoints)}</b></div>
                {result.newBadges?.length > 0 && (
                  <div>
                    <div className="note" style={{ marginBottom: 6 }}>เหรียญใหม่</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {result.newBadges.map((b) => <span key={b.id} className={`med ${tierClass(b.tier)}`} title={b.name}><BadgeIcon name={b.icon} /></span>)}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
