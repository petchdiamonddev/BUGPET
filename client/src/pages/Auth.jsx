import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { Logo } from '../components/Layout.jsx';
import { PwField, PwMeter } from '../components/PwField.jsx';
import { pwScore } from '../util.js';

const USERNAME = /^[a-zA-Z0-9_.-]{3,24}$/;
const EMAIL = /^\S+@\S+\.\S+$/;

// ภาพประกอบ: ตัวอย่างการเล่นหนึ่งด่านแบบเทอร์มินัล (ตกแต่งอย่างเดียว ไม่ใช่ข้อมูลจริง)
function Preview({ register }) {
  return (
    <div className="term" aria-hidden="true">
      <div className="tl"><i /><i /><i /></div>
      <pre>{`$ bugpet start sqli-login
✔ อินสแตนซ์พร้อมใช้งาน
$ ส่ง flag
✔ ถูกต้อง  +100 คะแนน
★ ได้เหรียญ "เลือดแรก"`}</pre>
    </div>
  );
}

function Steps({ step }) {
  const items = ['บัญชี', 'รหัสผ่านและยืนยัน'];
  return (
    <ol className="steps" aria-label="ขั้นตอนการสมัคร">
      {items.map((t, i) => (
        <li key={t} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
          <span>{i < step ? <Check size={14} /> : i + 1}</span>{t}
        </li>
      ))}
    </ol>
  );
}

export default function AuthPage({ register = false }) {
  const { user, login, register: signUp } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ username: '', email: '', password: '', confirm: '' });
  const [agree, setAgree] = useState(false);
  const [step, setStep] = useState(0);
  const [er, setEr] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef(null);
  const to = loc.state?.from || (register ? '/labs' : '/');

  // สลับระหว่างหน้า login/register แล้วล้างสถานะทั้งหมด
  useEffect(() => { setStep(0); setEr({}); setErr(''); }, [register]);
  // โฟกัสช่องแรกของแต่ละขั้นตอน เพื่อให้พิมพ์ต่อได้ทันที
  useEffect(() => { form.current?.querySelector('input:not([type=checkbox])')?.focus(); }, [step, register]);

  if (user) return <Navigate to={to} replace />;
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); if (er[k]) setEr({ ...er, [k]: undefined }); setErr(''); };
  const fail = (x) => {
    setEr(x);
    // ย้ายโฟกัสไปช่องแรกที่ผิด
    const first = Object.keys(x)[0];
    const ids = { username: 'u', email: 'e', password: 'p', confirm: 'p2', agree: 'agree' };
    requestAnimationFrame(() => document.getElementById(ids[first])?.focus());
    return false;
  };

  const checkAccount = () => {
    const x = {};
    if (!USERNAME.test(f.username.trim())) x.username = 'ใช้ a-z 0-9 _ . - ความยาว 3–24 ตัวอักษร';
    if (!EMAIL.test(f.email.trim())) x.email = 'รูปแบบอีเมลไม่ถูกต้อง เช่น you@example.com';
    return Object.keys(x).length ? fail(x) : true;
  };
  const checkSecurity = () => {
    const x = {};
    if (f.password.length < 8) x.password = 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร';
    else if (pwScore(f.password) < 2) x.password = 'รหัสผ่านง่ายเกินไป ลองเพิ่มความยาวหรือตัวอักษรหลายแบบ';
    if (f.confirm !== f.password) x.confirm = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';
    if (!agree) x.agree = 'ต้องยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวก่อนสมัคร';
    return Object.keys(x).length ? fail(x) : true;
  };
  const checkLogin = () => {
    const x = {};
    if (!f.email.trim()) x.email = 'กรอกอีเมลหรือชื่อผู้ใช้';
    if (!f.password) x.password = 'กรอกรหัสผ่าน';
    return Object.keys(x).length ? fail(x) : true;
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (register && step === 0) { if (checkAccount()) setStep(1); return; }
    if (!(register ? checkSecurity() : checkLogin())) return;
    setBusy(true);
    try {
      if (register) await signUp(f.username.trim(), f.email.trim(), f.password, true);
      else await login(f.email.trim(), f.password);
      nav(to, { replace: true });
    } catch (e2) {
      const msg = e2.status === 429 ? 'ลองมากเกินไป กรุณารอสักครู่แล้วลองใหม่' : e2.message;
      // ชื่อผู้ใช้/อีเมลซ้ำ ย้อนกลับไปขั้นตอนแรกให้แก้ได้ทันที
      if (register && /ชื่อผู้ใช้|อีเมล/.test(msg)) { setStep(0); setErr(msg); } else setErr(msg);
    } finally {
      setBusy(false);
    }
  };

  const title = register ? 'สร้างบัญชี' : 'เข้าสู่ระบบ';
  return (
    <div className="card auth">
      <div className="l">
        <Logo />
        <h1>{register ? 'เริ่มจากด่านง่าย แล้วไต่ขึ้นไป' : 'กลับมาลุยต่อ ห้องแล็บรออยู่'}</h1>
        <p className="note" style={{ fontSize: 14 }}>{register ? 'สมัครฟรี ใช้เวลาไม่ถึงนาที เริ่มเล่นได้ทันที' : 'เข้าสู่ระบบเพื่อส่ง flag และเก็บคะแนนต่อจากเดิม'}</p>
        <Preview register={register} />
      </div>
      <form className="r" onSubmit={submit} noValidate ref={form} aria-labelledby="auth-title">
        <div>
          <h2 id="auth-title">{title}</h2>
          <p className="note" style={{ marginTop: 4 }}>
            {register ? <>มีบัญชีแล้ว? <Link to="/login" state={loc.state} className="lk">เข้าสู่ระบบ</Link></> : <>ยังไม่มีบัญชี? <Link to="/register" state={loc.state} className="lk">สมัครฟรี</Link></>}
          </p>
        </div>
        {register && <Steps step={step} />}
        {err && <div className="alert" role="alert">{err}</div>}

        {register && step === 0 && (
          <>
            <div>
              <label className="l" htmlFor="u">ชื่อผู้ใช้</label>
              <div className="pwbox">
                <input id="u" className={`in${er.username ? ' bad' : ''}`} autoComplete="username" value={f.username} onChange={set('username')} placeholder="เช่น bughunter01" aria-invalid={!!er.username} aria-describedby="u-h" />
                {USERNAME.test(f.username.trim()) && <span className="okmark" aria-hidden="true"><Check size={16} /></span>}
              </div>
              <div id="u-h" className={er.username ? 'err' : 'help'}>{er.username || 'ชื่อนี้จะแสดงบนโปรไฟล์และตารางอันดับ'}</div>
            </div>
            <div>
              <label className="l" htmlFor="e">อีเมล</label>
              <input id="e" className={`in${er.email ? ' bad' : ''}`} autoComplete="email" inputMode="email" value={f.email} onChange={set('email')} type="email" aria-invalid={!!er.email} aria-describedby="e-h" />
              <div id="e-h" className={er.email ? 'err' : 'help'}>{er.email || 'ใช้เข้าสู่ระบบ ไม่แสดงให้ผู้อื่นเห็น'}</div>
            </div>
          </>
        )}

        {register && step === 1 && (
          <>
            <PwField id="p" label="รหัสผ่าน" value={f.password} onChange={set('password')} error={er.password} auto="new-password" placeholder="อย่างน้อย 8 ตัวอักษร" />
            <PwMeter value={f.password} />
            <PwField id="p2" label="ยืนยันรหัสผ่าน" value={f.confirm} onChange={set('confirm')} error={er.confirm} auto="new-password" />
            {f.confirm && f.confirm === f.password && !er.confirm && <div className="okm">รหัสผ่านตรงกัน</div>}
            <div>
              <label className="chk">
                <input id="agree" type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); if (er.agree) setEr({ ...er, agree: undefined }); }} aria-invalid={!!er.agree} aria-describedby={er.agree ? 'agree-err' : undefined} />
                <span>
                  ฉันอ่านและยอมรับ <Link to="/terms" target="_blank">ข้อกำหนดการใช้งาน</Link>, <Link to="/privacy" target="_blank">นโยบายความเป็นส่วนตัว</Link> และ <Link to="/rules" target="_blank">กติกาการใช้ห้องแล็บ</Link> และเข้าใจว่าระบบบันทึก IP และประวัติการเข้าสู่ระบบเพื่อความปลอดภัย
                </span>
              </label>
              {er.agree && <div className="err" id="agree-err">{er.agree}</div>}
            </div>
          </>
        )}

        {!register && (
          <>
            <div>
              <label className="l" htmlFor="e">อีเมลหรือชื่อผู้ใช้</label>
              <input id="e" className={`in${er.email ? ' bad' : ''}`} autoComplete="username" value={f.email} onChange={set('email')} aria-invalid={!!er.email} autoCapitalize="none" spellCheck={false} aria-describedby={er.email ? 'e-err' : undefined} />
              {er.email && <div className="err" id="e-err">{er.email}</div>}
            </div>
            <PwField id="p" label="รหัสผ่าน" value={f.password} onChange={set('password')} error={er.password} auto="current-password" />
          </>
        )}

        <div className="acts2">
          {register && step === 1 && <button type="button" className="btn gh" onClick={() => { setStep(0); setErr(''); }}><ArrowLeft size={16} />ย้อนกลับ</button>}
          <button className="btn pr grow" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : register ? (step === 0 ? 'ถัดไป' : 'สมัครใช้งาน') : 'เข้าสู่ระบบ'}</button>
        </div>
      </form>
    </div>
  );
}
