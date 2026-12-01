import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { Logo } from '../components/Layout.jsx';

export default function AuthPage({ register = false }) {
  const { user, login, register: signUp } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ username: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const to = loc.state?.from || '/';
  if (user) return <Navigate to={to} replace />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (register && f.password.length < 8) return setErr('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');
    setBusy(true);
    try {
      if (register) await signUp(f.username.trim(), f.email.trim(), f.password);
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
          <li><Check size={16} />ทุกด่านมีโจทย์และเป้าหมายชัดเจน</li>
          <li><Check size={16} />ได้คะแนนและเหรียญทันทีที่ส่ง flag ถูก</li>
          <li><Check size={16} />ดูอันดับของตัวเองเทียบกับคนอื่น</li>
        </ul>
      </div>
      <form className="r" onSubmit={submit}>
        <h2>{register ? 'สร้างบัญชี' : 'เข้าสู่ระบบ'}</h2>
        {register && (
          <div><label className="l" htmlFor="u">ชื่อผู้ใช้</label><input id="u" className="in" autoComplete="username" required value={f.username} onChange={set('username')} placeholder="เช่น bughunter01" /></div>
        )}
        <div>
          <label className="l" htmlFor="e">{register ? 'อีเมล' : 'อีเมลหรือชื่อผู้ใช้'}</label>
          <input id="e" className="in" autoComplete={register ? 'email' : 'username'} required value={f.email} onChange={set('email')} type={register ? 'email' : 'text'} />
        </div>
        <div>
          <label className="l" htmlFor="p">รหัสผ่าน</label>
          <input id="p" className="in" type="password" autoComplete={register ? 'new-password' : 'current-password'} required value={f.password} onChange={set('password')} placeholder={register ? 'อย่างน้อย 8 ตัวอักษร' : ''} />
        </div>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn pr" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : register ? 'สมัครใช้งาน' : 'เข้าสู่ระบบ'}</button>
        <p className="note">
          {register ? <>มีบัญชีแล้ว? <Link to="/login" style={{ color: 'var(--pr)', fontWeight: 600 }}>เข้าสู่ระบบ</Link></> : <>ยังไม่มีบัญชี? <Link to="/register" style={{ color: 'var(--pr)', fontWeight: 600 }}>สมัครฟรี</Link></>}
        </p>
      </form>
    </div>
  );
}
