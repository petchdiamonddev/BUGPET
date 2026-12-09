import { useState } from 'react';
import { useFetch } from '../../hooks.js';
import { Loading, ErrorBox, Empty } from '../../components/ui.jsx';
import { ago, dateTh } from '../../util.js';

const TH = {
  'lab.create': 'สร้างด่าน', 'lab.update': 'แก้ไขด่าน', 'lab.show': 'แสดงด่าน', 'lab.hide': 'ซ่อนด่าน', 'lab.delete': 'ลบด่าน', 'lab.reset': 'รีเซ็ตผลของด่าน',
  'user.ban': 'ระงับผู้เล่น', 'user.unban': 'ปลดระงับผู้เล่น', 'user.update': 'แก้ไขผู้เล่น', 'user.delete': 'ลบผู้เล่น', 'user.reset_password': 'รีเซ็ตรหัสผ่านผู้เล่น', 'user.view': 'เปิดดูข้อมูลผู้ใช้', 'user.clear_solves': 'ล้างผลการผ่านด่านของผู้เล่น',
};
const FILTERS = [['', 'ทั้งหมด'], ['lab', 'ด่าน'], ['user', 'ผู้เล่น']];

const target = (r) => {
  const d = r.detail || {};
  const name = d.title || d.username;
  return name ? `${name} (#${r.targetId})` : r.targetId ? `#${r.targetId}` : '';
};

export default function Audit() {
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useFetch(`/admin/audit?page=${page}&limit=30${kind ? `&action=${kind}.` : ''}`);
  return (
    <section className="card">
      <div className="h">บันทึกการทำงานของผู้ดูแล
        <div className="seg">{FILTERS.map(([k, t]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setPage(1); }}>{t}</button>)}</div>
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : data.length === 0 ? (
        <Empty title="ยังไม่มีบันทึก" hint="การสร้าง แก้ไข ระงับ หรือลบ จะแสดงที่นี่" />
      ) : (
        <>
          {data.map((r) => (
            <div className="slot" key={r.id}>
              <div><b>{TH[r.action] || r.action}</b><span className="note">{target(r)}</span></div>
              <div style={{ textAlign: 'right' }}><span>{r.actorName}</span><span className="note" title={dateTh(r.createdAt)}>{ago(r.createdAt)}</span></div>
            </div>
          ))}
          {meta.pages > 1 && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center', padding: 14 }}>
              <button className="btn gh sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
              <span className="note">หน้า {page} / {meta.pages}</span>
              <button className="btn gh sm" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>ถัดไป</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
