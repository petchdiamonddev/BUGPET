import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { Loading, ErrorBox, useToast } from '../../components/ui.jsx';

const blank = { title: '', description: '', difficulty: 'EASY', dockerImage: 'nginx:alpine', flag: '', points: 100, timeoutMin: 60, tags: '', isActive: true };

export default function LabForm() {
  const { id } = useParams();
  const edit = !!id;
  const nav = useNavigate();
  const { toast } = useToast();
  const [f, setF] = useState(blank);
  const [state, setState] = useState({ loading: edit, error: null });
  const [errs, setErrs] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!edit) return;
    api(`/admin/labs/${id}`)
      .then((r) => { setF({ ...r.data, tags: r.data.tags.join(', ') }); setState({ loading: false, error: null }); })
      .catch((error) => setState({ loading: false, error }));
  }, [id, edit]);

  if (state.loading) return <Loading />;
  if (state.error) return <ErrorBox error={state.error} />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrs({}); setMsg('');
    const body = {
      title: f.title, description: f.description, difficulty: f.difficulty, dockerImage: f.dockerImage, flag: f.flag,
      points: Number(f.points), timeoutMin: Number(f.timeoutMin), isActive: !!f.isActive,
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
    };
    try {
      await api(edit ? `/labs/${id}` : '/labs', { method: edit ? 'PUT' : 'POST', body });
      toast(edit ? 'บันทึกการแก้ไขแล้ว' : 'สร้างด่านแล้ว');
      nav('/admin/labs');
    } catch (err) {
      const fe = {};
      (err.data?.errors || []).forEach((x) => { fe[x.field] = x.message; });
      setErrs(fe);
      setMsg(Object.keys(fe).length ? 'กรุณาแก้ข้อมูลที่ขึ้นสีแดง' : err.message);
    } finally { setBusy(false); }
  };

  const F = ({ k, label, hint, children }) => (
    <div>
      <label className="l" htmlFor={k}>{label}</label>
      {children}
      {errs[k] ? <div className="err">{errs[k]}</div> : hint && <div className="help">{hint}</div>}
    </div>
  );

  return (
    <form className="card" onSubmit={submit} noValidate>
      <div className="h">{edit ? `แก้ไขด่าน: ${f.title}` : 'สร้างด่านใหม่'}<Link to="/admin/labs" style={{ color: 'var(--pr)', fontWeight: 500 }}>กลับไปรายการ</Link></div>
      <div className="pad stack">
        <F k="title" label="ชื่อด่าน"><input id="title" className={`in${errs.title ? ' bad' : ''}`} value={f.title} onChange={set('title')} /></F>
        <F k="description" label="โจทย์ที่ผู้เล่นเห็น" hint="ขึ้นบรรทัดใหม่ได้ เขียนเป้าหมายเป็นข้อๆ จะอ่านง่าย">
          <textarea id="description" className={`in${errs.description ? ' bad' : ''}`} rows={6} value={f.description} onChange={set('description')} />
        </F>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12 }}>
          <F k="difficulty" label="ระดับ">
            <select id="difficulty" className="in" value={f.difficulty} onChange={set('difficulty')}><option value="EASY">ง่าย</option><option value="MEDIUM">ปานกลาง</option><option value="HARD">ยาก</option></select>
          </F>
          <F k="points" label="คะแนน" hint="10–5000"><input id="points" type="number" className={`in mono${errs.points ? ' bad' : ''}`} value={f.points} onChange={set('points')} /></F>
          <F k="timeoutMin" label="เวลาแนะนำ (นาที)" hint="5–360"><input id="timeoutMin" type="number" className={`in mono${errs.timeoutMin ? ' bad' : ''}`} value={f.timeoutMin} onChange={set('timeoutMin')} /></F>
        </div>
        <F k="tags" label="แท็ก" hint="คั่นด้วยคอมมา เช่น SQLi, OWASP Top 10 (สูงสุด 12 แท็ก)"><input id="tags" className="in" value={f.tags} onChange={set('tags')} /></F>
        <F k="dockerImage" label="Docker image" hint="ผู้เล่นไม่เห็นค่านี้"><input id="dockerImage" className={`in mono${errs.dockerImage ? ' bad' : ''}`} value={f.dockerImage} onChange={set('dockerImage')} /></F>
        <F k="flag" label="Flag" hint="คำตอบที่ถูกต้อง ผู้เล่นไม่เห็นค่านี้ ส่งต้องตรงทุกตัวอักษร"><input id="flag" className={`in mono${errs.flag ? ' bad' : ''}`} value={f.flag} onChange={set('flag')} autoComplete="off" /></F>
        <div className="sw"><button type="button" className={`tg${f.isActive ? ' on' : ''}`} role="switch" aria-checked={!!f.isActive} aria-label="แสดงด่านให้ผู้เล่น" onClick={() => setF({ ...f, isActive: !f.isActive })} /><span>แสดงด่านนี้ให้ผู้เล่น</span></div>
        {msg && <div className="err" role="alert">{msg}</div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn pr" disabled={busy}>{busy ? 'กำลังบันทึก…' : edit ? 'บันทึกการแก้ไข' : 'สร้างด่าน'}</button>
          <Link className="btn gh" to="/admin/labs">ยกเลิก</Link>
        </div>
      </div>
    </form>
  );
}
