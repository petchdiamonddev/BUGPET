import { useEffect } from 'react';
import { useFetch } from '../../hooks.js';
import { Loading, ErrorBox } from '../../components/ui.jsx';
import { fmt } from '../../util.js';

const uptime = (s) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} วัน ${h} ชม.` : h ? `${h} ชม. ${m} นาที` : `${m} นาที`;
};

export default function System() {
  const { data: s, loading, error, reload } = useFetch('/admin/system');
  useEffect(() => {
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
  }, [reload]);
  if (loading && !s) return <Loading />;
  if (error && !s) return <ErrorBox error={error} retry={reload} />;
  const row = (k, v) => <div className="kv" key={k}><span>{k}</span><b>{v}</b></div>;
  return (
    <>
      <div className="kpis">
        <div className="card kpi"><span>ฐานข้อมูล</span><b>{s.db.ok ? 'ปกติ' : 'ติดต่อไม่ได้'}</b><small style={{ color: 'var(--mu)' }}>{s.db.latencyMs != null ? `ตอบใน ${s.db.latencyMs} มิลลิวินาที` : ''}</small></div>
        <div className="card kpi"><span>ด่านที่กำลังรัน</span><b>{fmt(s.instances.RUNNING + s.instances.STARTING)}</b><small style={{ color: 'var(--mu)' }}>ผ่านตัวสร้าง {s.instances.driver}</small></div>
        <div className="card kpi"><span>API เปิดมาแล้ว</span><b style={{ fontSize: 22 }}>{uptime(s.api.uptimeSec)}</b></div>
        <div className="card kpi"><span>หน่วยความจำ</span><b>{s.memory.rssMb} MB</b></div>
      </div>
      <div className="two" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <section className="card"><div className="h">เซิร์ฟเวอร์</div><div className="pad">
          {row('Node.js', s.api.node)}{row('โหมด', s.api.env)}{row('โหลดเฉลี่ย 1 นาที', `${s.host.load1m} (${s.host.cpus} คอร์)`)}{row('heap ที่ใช้', `${s.memory.heapUsedMb} MB`)}
        </div></section>
        <section className="card"><div className="h">อินสแตนซ์ของด่าน</div><div className="pad">
          {row('กำลังรัน', s.instances.RUNNING)}{row('กำลังเตรียม', s.instances.STARTING)}{row('หยุดแล้ว', s.instances.STOPPED)}{row('ล้มเหลว', s.instances.ERROR)}
        </div></section>
      </div>
      {s.instances.driver === 'dev' && <p className="note" style={{ marginTop: 12 }}>ตัวสร้างเป็นโหมดพัฒนา ยังไม่ได้สร้างคอนเทนเนอร์จริง ตั้ง INSTANCE_DRIVER=docker เมื่อพร้อมใช้ Docker</p>}
    </>
  );
}
