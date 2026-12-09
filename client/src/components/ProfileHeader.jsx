import { CalendarDays, Clock, Link2, MapPin } from 'lucide-react';
import { Avatar } from './ui.jsx';
import { ago, dateTh } from '../util.js';

// ส่วนหัวโปรไฟล์แบบ GitHub: รูป ชื่อที่แสดง @username แนะนำตัว และข้อมูลย่อ
export default function ProfileHeader({ p, children }) {
  const host = (() => { try { return new URL(p.website).host; } catch { return p.website; } })();
  return (
    <div className="ph prof">
      <Avatar name={p.username} avatar={p.avatar} id={p.id} size="lg" />
      <div className="who">
        <h1>{p.displayName || p.username}</h1>
        {p.displayName && <div className="handle">@{p.username}</div>}
        <p className="bio">{p.bio || 'ยังไม่ได้เขียนแนะนำตัว'}</p>
        <ul className="meta">
          {p.location && <li><MapPin size={15} />{p.location}</li>}
          {p.website && <li><Link2 size={15} /><a href={p.website} target="_blank" rel="noopener noreferrer nofollow ugc">{host}</a></li>}
          <li><CalendarDays size={15} />เข้าร่วมเมื่อ {dateTh(p.createdAt)}</li>
          {p.lastLoginAt && <li><Clock size={15} />เข้าล่าสุด {ago(p.lastLoginAt)}</li>}
        </ul>
        {children}
      </div>
    </div>
  );
}
