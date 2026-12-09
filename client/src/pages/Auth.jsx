import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Bug, ShieldCheck, Trophy } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { Logo } from '../components/Layout.jsx';
import { PwField, PwMeter } from '../components/PwField.jsx';
import { pwScore } from '../util.js';

const USERNAME = /^[a-zA-Z0-9_.-]{3,24}$/;

export default function AuthPage({ register = false }) {
  const { user, login, register: signUp } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ username: '', email: '', password: '', confirm: '' });
  const [agree, setAgree] = useState(false);
  const [er, setEr] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const to = loc.state?.from || '/';
  if (user) return <Navigate to={to} replace />;
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); if (er[k]) setEr({ ...er, [k]: undefined }); };

  const validate = () => {
    const x = {};
    if (register) {
      if (!USERNAME.test(f.username.trim())) x.username = 'ใช้ a-z 0-9 _ . - ความยาว 3–24 ตัวอักษร';
      if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) x.email = 'รูปแบบอีเมลไม่ถูกต้อง';
      if (f.password.length < 8) x.password = 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร';
      else if (pwScore(f.password) < 2) x.password = 'รหัสผ่านง่ายเกินไป ลองเพิ่มความยาวหรือตัวอักษรหลายแบบ';
      if (f.confirm !== f.password) x.confirm = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';
      if (!agree) x.agree = 'ต้องยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวก่อนสมัคร';
    } else {
      if (!f.email.trim()) x.email = 'กรอกอีเมลหรือชื่อผู้ใช้';
      if (!f.password) x.password = 'กรอกรหัสผ่าน';
    }
    setEr(x);
    return !Object.keys(x).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!validate()) return;
    setBusy(true);
    try {
      if (register) await signUp(f.username.trim(), f.email.trim(), f.password, true);
      else await login(f.email.trim(), f.password);
      nav(to, { replace: true });
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card auth">
      <div className="l">
        <Logo />
        <h1>{register ? 'เริ่มจากด่านง่าย แล้วไต่ขึ้นไป' : 'กลับมาลุยต่อ ห้องแล็บรออยู่'}</h1>
        <p className="note" style={{ fontSize: 14 }}>{register ? 'สมัครฟรี เริ่มเล่นได้ทันที' : 'เข้าสู่ระบบเพื่อส่ง flag และเก็บคะแนน'}</p>
        <ul className="ul">
          <li><Bug size={16} />ทุกด่านมีโจทย์และเป้าหมายชัดเจน</li>
          <li><Trophy size={16} />ได้คะแนนและเหรียญทันทีที่ส่ง flag ถูก</li>
          <li><ShieldCheck size={16} />ข้อมูลของคุณปลอดภัย ตามนโยบายความเป็นส่วนตัว (PDPA)</li>
        </ul>
      </div>
      <form className="r" onSubmit={submit} noValidate>
        <h2>{register ? 'สร้างบัญชี' : 'เข้าสู่ระบบ'}</h2>
        {register && (
          <div>
            <label className="l" htmlFor="u">ชื่อผู้ใช้</label>
            <input id="u" className={`in${er.username ? ' bad' : ''}`} autoComplete="username" value={f.username} onChange={set('username')} placeholder="เช่น bughunter01" aria-invalid={!!er.username} />
            {er.username ? <div className="err">{er.username}</div> : <div className="help">ชื่อนี้จะแสดงบนโปรไฟล์และอันดับ</div>}
          </div>
        )}
        <div>
          <label className="l" htmlFor="e">{register ? 'อีเมล' : 'อีเมลหรือชื่อผู้ใช้'}</label>
          <input id="e" className={`in${er.email ? ' bad' : ''}`} autoComplete={register ? 'email' : 'username'} value={f.email} onChange={set('email')} type={register ? 'email' : 'text'} aria-invalid={!!er.email} />
          {er.email && <div className="err">{er.email}</div>}
        </div>
        <PwField id="p" label="รหัสผ่าน" value={f.password} onChange={set('password')} error={er.password} auto={register ? 'new-password' : 'current-password'} placeholder={register ? 'อย่างน้อย 8 ตัวอักษร' : ''} />
        {register && <PwMeter value={f.password} />}
        {register && <PwField id="p2" label="ยืนยันรหัสผ่าน" value={f.confirm} onChange={set('confirm')} error={er.confirm} auto="new-password" />}
        {register && (
          <div>
            <label className="chk">
              <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); if (er.agree) setEr({ ...er, agree: undefined }); }} aria-invalid={!!er.agree} />
              <span>
                ฉันอ่านและยอมรับ <Link to="/terms" target="_blank">ข้อกำหนดการใช้งาน</Link>, <Link to="/privacy" target="_blank">นโยบายความเป็นส่วนตัว</Link> และ <Link to="/rules" target="_blank">กติกาการใช้ห้องแล็บ</Link> และเข้าใจว่าระบบจะบันทึก IP และประวัติการเข้าสู่ระบบเพื่อความปลอดภัย
              </span>
            </label>
            {er.agree && <div className="err">{er.agree}</div>}
          </div>
        )}
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn pr" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : register ? 'สมัครใช้งาน' : 'เข้าสู่ระบบ'}</button>
        <p className="note">
          {register ? <>มีบัญชีแล้ว? <Link to="/login" style={{ color: 'var(--pr)', fontWeight: 600 }}>เข้าสู่ระบบ</Link></> : <>ยังไม่มีบัญชี? <Link to="/register" style={{ color: 'var(--pr)', fontWeight: 600 }}>สมัครฟรี</Link></>}
        </p>
      </form>
    </div>
  );
}
