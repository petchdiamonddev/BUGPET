import { NavLink, Outlet } from 'react-router-dom';
import { LayoutGrid, BookOpen, Users, ScrollText, Activity } from 'lucide-react';
import { PageHead } from '../../components/ui.jsx';

const N = [['/admin', LayoutGrid, 'ภาพรวม', true], ['/admin/labs', BookOpen, 'ด่าน'], ['/admin/users', Users, 'ผู้เล่น'], ['/admin/audit', ScrollText, 'บันทึกการทำงาน'], ['/admin/system', Activity, 'สถานะระบบ']];

export default function AdminLayout() {
  return (
    <>
      <PageHead title="แผงผู้ดูแล" desc="จัดการด่าน ผู้เล่น และดูภาพรวมของระบบ" />
      <div className="shell">
        <nav className="side" aria-label="เมนูผู้ดูแล">
          {N.map(([to, I, t, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'on' : '')}>
              <I size={16} />{t}
            </NavLink>
          ))}
        </nav>
        <div><Outlet /></div>
      </div>
    </>
  );
}
