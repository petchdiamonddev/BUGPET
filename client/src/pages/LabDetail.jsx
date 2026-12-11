import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Copy, ExternalLink, Lightbulb, Lock, Square, Timer } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFetch, useTitle } from '../hooks.js';
import { DiffChip, BadgeIcon, tierClass, Loading, ErrorBox, useToast } from '../components/ui.jsx';
import { useInstance, clock } from '../instance.jsx';
import { fmt, dateTh } from '../util.js';

function Hints({ lab, onChange }) {
  const { toast, confirm } = useToast();
  const { data, loading, error, reload } = useFetch(`/labs/${lab.id}/hints`, []);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const unlock = (i) => api(`/labs/${lab.id}/hints/${i}/unlock`, { method: 'POST' }).then(() => {
    reload();
    onChange?.();
    toast('เปิดคำใบ้แล้ว คะแนนด่านนี้ลดลง 10%');
  }).catch((e) => toast(e.message));
  return (
    <div className="sec">
      <h2>คำใบ้ <span className="note" style={{ fontWeight: 400 }}>เปิดแต่ละข้อหักคะแนนด่านนี้ 10%</span></h2>
      {data.hints.map((h) => (
        <div className="hint" key={h.index}>
          {h.unlocked ? (
            <>
              <div className="hh"><Lightbulb size={16} />คำใบ้ข้อ {h.index + 1}<span className="c">เปิดแล้ว</span></div>
              <div className="t">{h.text}</div>
            </>
          ) : (
            <button type="button" onClick={() => confirm({
              title: `เปิดคำใบ้ข้อ ${h.index + 1}?`,
              body: `คะแนนที่จะได้จากด่านนี้ลดจาก ${data.pointsNow} เหลือ ${data.pointsIfNextHint}`,
              ok: 'เปิดคำใบ้',
              onOk: () => unlock(h.index),
            })}>
              <Lock size={16} />คำใบ้ข้อ {h.index + 1}<span className="c">หัก 10%</span>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Target({ lab }) {
  const { instance, left, start, stop, extend } = useInstance();
  const { toast, confirm } = useToast();
  const [busy, setBusy] = useState(false);
  const mine = instance && instance.labId === lab.id ? instance : null;
  const other = instance && !mine;

  const run = async (fn, okMsg) => {
    setBusy(true);
    try { await fn(); if (okMsg) toast(okMsg); } catch (e) { toast(e.message); } finally { setBusy(false); }
  };
  const copy = () => navigator.clipboard?.writeText(mine.url).then(() => toast('คัดลอกลิงก์แล้ว'), () => toast(mine.url));

  return (
    <section className="card">
      <div className="h">เป้าหมายของคุณ
        <span className={`chip ${mine ? 'te' : 'nu'}`}>{mine ? <><span className="dot" />กำลังรัน</> : 'ยังไม่เริ่ม'}</span>
      </div>
      <div className="pad stack">
        {mine ? (
          <>
            <div className="url"><ExternalLink size={14} />{mine.url}</div>
            <div className="kv" style={{ padding: 0 }}><span>เวลาที่เหลือ</span><b className="mono" aria-live="off">{clock(left)}</b></div>
            <div style={{ display: 'flex', gap: 8 }}>
              <a className="btn pr" style={{ flex: 1 }} href={mine.url} target="_blank" rel="noreferrer noopener"><ExternalLink size={15} />เปิดเว็บเป้าหมาย</a>
              <button className="btn gh" type="button" onClick={copy} aria-label="คัดลอกลิงก์"><Copy size={15} /></button>
              <button className="btn gh" type="button" disabled={busy} onClick={() => run(extend, 'ต่อเวลาแล้ว')} aria-label="ต่อเวลา" title="ต่อเวลา"><Timer size={15} /></button>
              <button className="btn gh" type="button" disabled={busy} aria-label="หยุดด่าน" title="หยุดด่าน"
                onClick={() => confirm({ title: 'หยุดด่านนี้?', body: 'คอนเทนเนอร์และทุกอย่างที่ค้างอยู่ในแล็บจะถูกลบ คะแนนที่ได้แล้วยังอยู่', ok: 'หยุดด่าน', danger: true, onOk: () => run(stop, 'หยุดด่านแล้ว') })}><Square size={15} /></button>
            </div>
          </>
        ) : other ? (
          <>
            <p className="note">คุณมีอีกด่านที่รันอยู่ ({instance.labTitle}) เปิดได้ทีละด่าน</p>
            <button className="btn pr" type="button" disabled={busy}
              onClick={() => run(async () => { await stop(); await start(lab.id); }, 'เริ่มด่านแล้ว')}>หยุดด่านเดิมแล้วเริ่มด่านนี้</button>
          </>
        ) : (
          <>
            <p className="note">คอนเทนเนอร์แยกเฉพาะคุณ ปิดอัตโนมัติใน {lab.timeoutMin} นาที</p>
            <button className="btn pr" type="button" disabled={busy} onClick={() => run(() => start(lab.id), 'เริ่มด่านแล้ว')}>{busy ? 'กำลังเตรียมคอนเทนเนอร์…' : 'เริ่มด่าน'}</button>
          </>
        )}
      </div>
    </section>
  );
}

export default function LabDetail() {
  const { id } = useParams();
  const { user, patchUser } = useAuth();
  const { instance } = useInstance();
  const { toast } = useToast();
  const { data: lab, loading, error, reload } = useFetch(`/labs/${id}`, [user?.id]);
  useTitle(lab?.title ?? 'ด่านทดสอบ');
  const [flag, setFlag] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const running = instance?.labId === lab.id && instance.status === 'RUNNING';

  const submit = async (e) => {
    e.preventDefault();
    if (!flag.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await api(`/solves/labs/${lab.id}/submit`, { method: 'POST', body: { flag: flag.trim() } });
      setResult(r);
      patchUser({ points: r.totalPoints });
      api('/auth/me').then((m) => patchUser({ level: m.data.level })).catch(() => {});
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
          {user && !lab.isSolved && lab.hintsCount > 0 && <Hints lab={lab} />}
        </section>
        <aside className="stack">
          {user && !lab.isSolved && <Target lab={lab} />}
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
                <button className="btn pr" disabled={busy || !flag.trim() || running !== true}>{busy ? 'กำลังตรวจ…' : 'ตรวจคำตอบ'}</button>
                {running !== true && <p className="note">เริ่มด่านก่อนจึงจะส่ง flag ได้</p>}
                {result && !result.isCorrect && <div className="err" role="alert">{result.message}</div>}
              </form>
            )}
          </section>
          {result?.isCorrect && (
            <section className="card" style={{ borderColor: 'var(--ez)' }}>
              <div className="h" style={{ color: 'var(--ezt)' }}>{result.isFirstBlood ? 'First Blood! ' : ''}พิชิตด่านสำเร็จ</div>
              <div className="pad stack">
                <div className="kv" style={{ padding: 0 }}><span>คะแนนที่ได้</span><b>+{result.earnedPoints}{result.bonusPoints ? ` (โบนัส +${result.bonusPoints})` : ''}</b></div>
                {result.hintsUsed > 0 && <div className="note">ใช้คำใบ้ {result.hintsUsed} ข้อ หักไป {result.penaltyPercent}% จาก {result.labPoints}</div>}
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
