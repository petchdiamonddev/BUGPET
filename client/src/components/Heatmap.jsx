import { useMemo } from 'react';
import { fmt } from '../util.js';

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const level = (n) => (n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
const dow = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();

// ปฏิทินกิจกรรมแบบ GitHub: คอลัมน์ = สัปดาห์ (เริ่มวันอาทิตย์) แถว = วันในสัปดาห์
export default function Heatmap({ calendar }) {
  const weeks = useMemo(() => {
    const out = [];
    let cur = new Array(dow(calendar.days[0].date)).fill(null);
    for (const d of calendar.days) {
      cur.push(d);
      if (cur.length === 7) { out.push(cur); cur = []; }
    }
    if (cur.length) out.push(cur.concat(new Array(7 - cur.length).fill(null)));
    return out;
  }, [calendar]);

  // ป้ายเดือนวางเหนือสัปดาห์แรกของเดือนนั้น
  const labels = weeks.map((w, i) => {
    const first = w.find(Boolean);
    const m = Number(first.date.slice(5, 7)) - 1;
    const prev = i ? Number(weeks[i - 1].find(Boolean).date.slice(5, 7)) - 1 : -1;
    return m !== prev ? MONTHS[m] : '';
  });

  return (
    <div className="heat">
      <div className="hscroll">
        <div role="img" aria-label={`ปฏิทินกิจกรรม ผ่านด่าน ${calendar.total} ด่านในรอบ 1 ปี`}>
          <div className="hm">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
          <div className="hg">
            {weeks.map((w, i) => (
              <div className="hw" key={i}>
                {w.map((d, j) => (d
                  ? <i key={j} className={`l${level(d.count)}`} title={`${d.count ? `ผ่าน ${d.count} ด่าน` : 'ไม่มีกิจกรรม'} · ${d.date}`} />
                  : <i key={j} className="x" />))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="hf">
        <span><b>{fmt(calendar.total)}</b> ด่านในรอบ 1 ปี · <b>{calendar.activeDays}</b> วันที่เล่น · สตรีคปัจจุบัน <b>{calendar.currentStreak}</b> วัน · สตรีคยาวสุด <b>{calendar.longestStreak}</b> วัน</span>
        <span className="lg" aria-hidden="true">น้อย <i className="l0" /><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /> มาก</span>
      </div>
    </div>
  );
}
