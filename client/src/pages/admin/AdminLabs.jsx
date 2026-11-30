import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { api, qs } from '../../api.js';
import { useFetch, useDebounced } from '../../hooks.js';
import { DiffChip, Loading, ErrorBox, useToast } from '../../components/ui.jsx';
import { fmt } from '../../util.js';

export default function AdminLabs() {
  const nav = useNavigate();
  const { toast, confirm } = useToast();
  const [q, setQ] = useState('');
  const [active, setActive] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const search = useDebounced(q.trim());
  const { data, loading, error, reload } = useFetch(`/admin/labs${qs({ search, active, difficulty })}`);

  const toggle = async (l) => {
    try {
      await api(`/admin/labs/${l.id}/toggle`, { method: 'PATCH' });
      toast(`${l.isActive ? 'ซ่อน' : 'แสดง'}ด่าน ${l.title} แล้ว`);
      reload();
    } catch (e) { toast(e.message); }
  };
  const reset = (l) => confirm({
    title: `ล้างผลผู้เล่นของ "${l.title}"?`,
    body: `ผู้เล่น ${l.solvesCount} คนจะต้องผ่านด่านนี้ใหม่ และคะแนนที่ได้จากด่านนี้จะถูกหักออก`,
    ok: 'ล้างผล', danger: true,
    onOk: async () => { await api(`/admin/labs/${l.id}/reset`, { method: 'POST' }); toast('ล้างผลแล้ว'); reload(); },
  });
  const del = (l) => confirm({
    title: `ลบด่าน "${l.title}" ถาวร?`,
    body: 'ลบแล้วกู้คืนไม่ได้ ผลการผ่านด่านของผู้เล่นจะหายไปด้วย ถ้าแค่ไม่อยากให้เห็น ให้ใช้สวิตช์ซ่อนแทน',
    ok: 'ลบด่าน', danger: true,
    onOk: async () => { await api(`/labs/${l.id}`, { method: 'DELETE' }); toast('ลบด่านแล้ว'); reload(); },
  });

  return (
    <>
      <div className="bar">
        <div className="search"><Search size={16} /><input className="field" placeholder="ค้นชื่อด่านหรือคำอธิบาย" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหาด่าน" /></div>
        <div className="seg">
          {[['all', 'ทั้งหมด'], ['active', 'แสดงอยู่'], ['inactive', 'ซ่อน']].map(([k, t]) => <button key={k} className={active === k ? 'on' : ''} onClick={() => setActive(k)}>{t}</button>)}
        </div>
        <select className="sel" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="ระดับ">
          <option value="all">ทุกระดับ</option><option value="EASY">ง่าย</option><option value="MEDIUM">ปานกลาง</option><option value="HARD">ยาก</option>
        </select>
        <span className="grow" />
        <Link className="btn pr" to="/admin/labs/new"><Plus size={16} />สร้างด่านใหม่</Link>
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : (
        <section className="card">
          <div className="tw">
            <table>
              <thead><tr><th>ด่าน</th><th>ระดับ</th><th>คะแนน</th><th>Docker image</th><th>ผ่านแล้ว</th><th>แสดง</th><th /></tr></thead>
              <tbody>
                {data.length ? data.map((l) => (
                  <tr key={l.id}>
                    <td><b>{l.title}</b><div className="note">{l.tags.join(' · ')}</div></td>
                    <td><DiffChip d={l.difficulty} /></td>
                    <td className="mono">{l.points}</td>
                    <td><span className="tag">{l.dockerImage}</span></td>
                    <td className="mono">{fmt(l.solvesCount)}</td>
                    <td><button className={`tg${l.isActive ? ' on' : ''}`} role="switch" aria-checked={l.isActive} aria-label={`แสดงด่าน ${l.title}`} onClick={() => toggle(l)} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button className="btn gh sm" onClick={() => nav(`/admin/labs/${l.id}`)}>แก้ไข</button>{' '}
                      <button className="btn gh sm" onClick={() => reset(l)} disabled={!l.solvesCount}>ล้างผล</button>{' '}
                      <button className="btn dg out sm" onClick={() => del(l)}>ลบ</button>
                    </td>
                  </tr>
                )) : <tr><td colSpan={7} style={{ textAlign: 'center', padding: 36, color: 'var(--mu)' }}>ไม่พบด่านที่ตรงกัน</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
