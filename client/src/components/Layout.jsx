import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Bug, BookOpen, Trophy, Award, User, Shield, LogOut, Lock, Home } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useInstance, clock } from '../instance.jsx';
import { Avatar } from './ui.jsx';
import { fmt } from '../util.js';
import { useTitle } from '../hooks.js';

export const Logo = () => (
  <span className="logo"><span className="mark"><Bug size={19} /></span>BUGPET</span>
);

const links = [
  ['/labs', BookOpen, 'ด่านทดสอบ'],
  ['/leaderboard', Trophy, 'อันดับ'],
  ['/badges', Award, 'เหรียญ'],
];

function Nav() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setOpen(false);
  }, [loc.pathname]);
  return (
    <header className="top">
      <div className="wrap nav">
        <Link to="/" aria-label="หน้าหลัก"><Logo /></Link>
        <nav className="links">
          {links.map(([to, I, t]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'on' : '')}><I size={16} />{t}</NavLink>
          ))}
        </nav>
        <span className="grow" />
        {user ? (
          <>
            <span className="chip pr" title="คะแนนสะสม" style={{ padding: '4px 12px' }}>{fmt(user.points)} คะแนน</span>
            <button className="me" aria-expanded={open} aria-label="เมนูบัญชี" onClick={() => setOpen(!open)}>
              <Avatar name={user.username} avatar={user.avatar} id={user.id} />
            </button>
            <div className={`menu${open ? ' open' : ''}`}>
              <div style={{ padding: '8px 10px' }}><b>{user.username}</b><div className="note">{user.email}</div></div>
              <hr />
              <Link to="/profile"><User size={16} />โปรไฟล์ของฉัน</Link>
              <Link to="/profile/security"><Lock size={16} />เปลี่ยนรหัสผ่าน</Link>
              {user.role === 'ADMIN' && <Link to="/admin"><Shield size={16} />แผงผู้ดูแล</Link>}
              <hr />
              <button style={{ color: 'var(--dg)' }} onClick={logout}><LogOut size={16} />ออกจากระบบ</button>
            </div>
          </>
        ) : (
          <>
            <Link className="btn gh sm" to="/login">เข้าสู่ระบบ</Link>
            <Link className="btn pr sm" to="/register">สมัครฟรี</Link>
          </>
        )}
      </div>
    </header>
  );
}

function Footer() {
  const { user } = useAuth();
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="fg">
          <div>
            <Logo />
            <p className="note" style={{ marginTop: 10, maxWidth: '36ch' }}>ห้องแล็บฝึกความปลอดภัยเว็บ ใช้เพื่อการเรียนรู้อย่างรับผิดชอบเท่านั้น</p>
          </div>
          <nav>
            <p className="e">สำรวจ</p>
            <Link to="/labs">ด่านทดสอบ</Link><Link to="/leaderboard">ตารางอันดับ</Link><Link to="/badges">เหรียญรางวัล</Link>
          </nav>
          <nav>
            <p className="e">บัญชี</p>
            {user ? <Link to="/profile">โปรไฟล์</Link> : <><Link to="/login">เข้าสู่ระบบ</Link><Link to="/register">สมัครฟรี</Link></>}
          </nav>
          <nav>
            <p className="e">กฎหมาย</p>
            <Link to="/terms">ข้อกำหนดการใช้งาน</Link><Link to="/privacy">นโยบายความเป็นส่วนตัว</Link><Link to="/cookies">นโยบายคุกกี้</Link><Link to="/rules">กติกาห้องแล็บ</Link>
          </nav>
        </div>
        <div className="fb"><span>© 2026 BUGPET โปรเจกต์เพื่อการศึกษา</span><span>ห้ามโจมตีระบบนอกห้องแล็บ</span></div>
      </div>
    </footer>
  );
}

function Tabs() {
  const { user } = useAuth();
  const T = [
    ['/', Home, 'หน้าหลัก', true],
    ['/labs', BookOpen, 'ด่าน'],
    ['/leaderboard', Trophy, 'อันดับ'],
    ['/badges', Award, 'เหรียญ'],
    [user ? '/profile' : '/login', User, user ? 'ฉัน' : 'เข้าระบบ'],
  ];
  return (
    <nav className="tabs-m" aria-label="เมนูหลัก">
      {T.map(([to, I, t, end]) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'on' : '')}><I size={20} />{t}</NavLink>
      ))}
    </nav>
  );
}

// แถบด่านที่กำลังรันอยู่ แสดงทุกหน้า ยกเว้นหน้าด่านนั้นเอง
function Dock() {
  const { instance, left } = useInstance();
  const loc = useLocation();
  if (!instance || loc.pathname === `/labs/${instance.labId}`) return null;
  return (
    <div id="dock" role="status">
      <div className="dr">
        <span className="chip te"><span className="dot" />รันอยู่</span>
        <div className="t"><b>{instance.labTitle}</b><span>ปิดอัตโนมัติเมื่อหมดเวลา</span></div>
        <span className="tm">{clock(left)}</span>
        <Link className="btn pr sm" to={`/labs/${instance.labId}`}>กลับไปที่ด่าน</Link>
      </div>
    </div>
  );
}

// ชื่อหน้าของเส้นทางคงที่ (เส้นทางที่ขึ้นกับข้อมูล เช่น /labs/:id ให้หน้านั้นตั้งเองด้วย useTitle)
const TITLES = [
  [/^\/$/, null],
  [/^\/labs$/, 'ด่านทดสอบ'],
  [/^\/leaderboard$/, 'ตารางอันดับ'],
  [/^\/badges$/, 'เหรียญรางวัล'],
  [/^\/terms$/, 'ข้อกำหนดการใช้งาน'],
  [/^\/privacy$/, 'นโยบายความเป็นส่วนตัว'],
  [/^\/cookies$/, 'นโยบายคุกกี้'],
  [/^\/rules$/, 'กติกาการใช้ห้องแล็บ'],
  [/^\/login$/, 'เข้าสู่ระบบ'],
  [/^\/register$/, 'สมัครสมาชิก'],
  [/^\/profile(\/|$)/, 'โปรไฟล์ของฉัน'],
  [/^\/admin(\/|$)/, 'ผู้ดูแลระบบ'],
];
const DYNAMIC = /^\/(labs|players)\/[^/]+$/;

export function Layout() {
  const { pathname } = useLocation();
  const main = useRef(null);
  const first = useRef(true);
  const hit = TITLES.find(([re]) => re.test(pathname));
  useTitle(DYNAMIC.test(pathname) ? undefined : hit ? hit[1] : 'ไม่พบหน้านี้');
  useEffect(() => {
    window.scrollTo(0, 0);
    // ข้ามตอนโหลดครั้งแรก (ไม่แย่งโฟกัสจาก autofocus) แล้วย้ายโฟกัสไปหัวข้อหน้าใหม่ ให้ screen reader รู้ว่าหน้าเปลี่ยน
    if (first.current) { first.current = false; return; }
    const el = main.current;
    if (!el || el.contains(document.activeElement)) return;
    const h1 = el.querySelector('h1');
    const target = h1 || el;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }, [pathname]);
  const skip = (e) => {
    e.preventDefault();
    main.current?.focus();
    main.current?.scrollIntoView();
  };
  return (
    <>
      <a className="skip" href="#main" onClick={skip}>ข้ามไปที่เนื้อหาหลัก</a>
      <Nav />
      <main className="wrap" id="main" tabIndex={-1} ref={main}><Outlet /></main>
      <Footer />
      <Dock />
      <Tabs />
    </>
  );
}

// หน้าที่ต้องล็อกอิน (role='ADMIN' สำหรับแผงผู้ดูแล)
export function Guard({ role, children }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="card pad note" style={{ textAlign: 'center', padding: 40 }}>กำลังตรวจสอบเซสชัน…</div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (role && user.role !== role)
    return (
      <div className="card pad" style={{ textAlign: 'center', padding: 40 }}>
        <b>ไม่มีสิทธิ์เข้าหน้านี้</b>
        <p className="note">หน้านี้สำหรับผู้ดูแลระบบเท่านั้น</p>
      </div>
    );
  return children;
}
