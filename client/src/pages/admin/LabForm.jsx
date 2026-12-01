import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../api.js';
import { Loading, ErrorBox, useToast } from '../../components/ui.jsx';

const blank = { title: '', description: '', difficulty: 'EASY', dockerImage: 'nginx:alpine', flag: '', points: 100, timeoutMin: 60, tags: '', isActive: true, hints: [], slots: [] };

const SLOT_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const splitVariants = (s) => [...new Set(['secure', ...s.split(',').map((v) => v.trim()).filter(Boolean)])];

// แปลง slots/config จาก API เป็นแถวที่แก้ในฟอร์มได้ และกลับกัน
const toRows = (slots = {}, config = {}) => Object.entries(slots).map(([key, vs]) => ({ key, variants: vs.filter((v) => v !== 'secure').join(', '), value: config[key] ?? 'secure' }));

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
      .then((r) => { setF({ ...r.data, tags: r.data.tags.join(', '), hints: r.data.hints ?? [], slots: toRows(r.data.slots, r.data.config) }); setState({ loading: false, error: null }); })
      .catch((error) => setState({ loading: false, error }));
  }, [id, edit]);

  if (state.loading) return <Loading />;
  if (state.error) return <ErrorBox error={state.error} />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErrs({}); setMsg('');
    const keys = f.slots.map((s) => s.key.trim());
    if (keys.some((k) => !SLOT_KEY.test(k)) || new Set(keys).size !== keys.length) {
      return setMsg('ชื่อช่องโหว่ต้องเป็นตัวพิมพ์เล็ก ตัวเลข หรือ _ (ขึ้นต้นด้วยตัวอักษร) และห้ามซ้ำกัน');
    }
    setBusy(true);
    const slots = {}, config = {};
    f.slots.forEach((s) => {
      const vs = splitVariants(s.variants);
      slots[s.key.trim()] = vs;
      config[s.key.trim()] = vs.includes(s.value) ? s.value : 'secure';
    });
    const body = {
      hints: f.hints.map((h) => h.trim()).filter(Boolean), slots, config,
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
        <div>
          <label className="l">คำใบ้ <span className="note" style={{ fontWeight: 400 }}>เปิดแต่ละข้อหักคะแนนผู้เล่น 10% (ไม่เกิน 5 ข้อ)</span></label>
          <div className="stack">
            {f.hints.map((h, i) => (
              <div key={i} style={{ display: 'flex', gap: 8 }}>
                <textarea className="in" rows={2} maxLength={500} aria-label={`คำใบ้ข้อ ${i + 1}`} value={h} onChange={(e) => setF({ ...f, hints: f.hints.map((x, j) => (j === i ? e.target.value : x)) })} />
                <button type="button" className="btn gh sm" aria-label={`ลบคำใบ้ข้อ ${i + 1}`} onClick={() => setF({ ...f, hints: f.hints.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
              </div>
            ))}
            {f.hints.length < 5 && <div><button type="button" className="btn gh sm" onClick={() => setF({ ...f, hints: [...f.hints, ''] })}><Plus size={15} />เพิ่มคำใบ้</button></div>}
          </div>
        </div>
        <div>
          <label className="l">ช่องโหว่ของด่าน</label>
          <p className="note" style={{ marginBottom: 8 }}>ตั้งชื่อจุดที่ด่านเปิดช่องโหว่ได้ (เช่น search) ใส่ตัวเลือกคั่นด้วยคอมมา แล้วเลือกว่าด่านนี้ใช้แบบไหน ตัวเลือก secure (ไม่มีช่องโหว่) มีให้เสมอ ค่าที่เลือกส่งเข้าคอนเทนเนอร์เป็น LAB_CONFIG</p>
          <div className="card" style={{ boxShadow: 'none' }}>
            {f.slots.length === 0 && <p className="pad note">ยังไม่มีช่องโหว่ ด่านจะรันตามค่าเริ่มต้นของ image</p>}
            {f.slots.map((s, i) => {
              const upd = (patch) => setF({ ...f, slots: f.slots.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              const vs = splitVariants(s.variants);
              return (
                <div className="slot" key={i} style={{ alignItems: 'flex-end' }}>
                  <div style={{ flex: '1 1 130px' }}><label className="l" htmlFor={`sk${i}`}>ชื่อ</label><input id={`sk${i}`} className="in mono" value={s.key} onChange={(e) => upd({ key: e.target.value })} placeholder="search" /></div>
                  <div style={{ flex: '2 1 180px' }}><label className="l" htmlFor={`sv${i}`}>ตัวเลือก</label><input id={`sv${i}`} className="in mono" value={s.variants} onChange={(e) => upd({ variants: e.target.value })} placeholder="sqli, xss" /></div>
                  <div style={{ flex: '1 1 130px' }}><label className="l" htmlFor={`sc${i}`}>ใช้ในด่านนี้</label>
                    <select id={`sc${i}`} className="in" value={vs.includes(s.value) ? s.value : 'secure'} onChange={(e) => upd({ value: e.target.value })}>{vs.map((v) => <option key={v} value={v}>{v}</option>)}</select>
                  </div>
                  <button type="button" className="btn gh sm" aria-label={`ลบช่องโหว่ ${s.key || i + 1}`} onClick={() => setF({ ...f, slots: f.slots.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
                </div>
              );
            })}
          </div>
          {f.slots.length < 12 && <div style={{ marginTop: 8 }}><button type="button" className="btn gh sm" onClick={() => setF({ ...f, slots: [...f.slots, { key: '', variants: '', value: 'secure' }] })}><Plus size={15} />เพิ่มช่องโหว่</button></div>}
          {f.slots.length > 0 && <div className="cfg" style={{ marginTop: 10 }}>LAB_CONFIG=<b>{f.slots.map((s) => `${s.key || '?'}=${splitVariants(s.variants).includes(s.value) ? s.value : 'secure'}`).join(',')}</b></div>}
        </div>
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
