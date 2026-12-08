// ปฏิทินกิจกรรมแบบ GitHub: นับจำนวนด่านที่ผ่านต่อวัน (เวลาไทย) ย้อนหลัง 52 สัปดาห์ และคำนวณสตรีค

const TZ_OFFSET_MS = 7 * 3600 * 1000;
const dayKey = (d) => new Date(new Date(d).getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);

export const buildCalendar = (solves, now = new Date(), days = 365) => {
  const counts = new Map();
  for (const s of solves) counts.set(dayKey(s.solvedAt), (counts.get(dayKey(s.solvedAt)) || 0) + 1);

  const today = dayKey(now);
  const cells = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const k = dayKey(new Date(new Date(`${today}T00:00:00Z`).getTime() - i * 86400000));
    cells.push({ date: k, count: counts.get(k) || 0 });
  }

  let longest = 0;
  let run = 0;
  for (const c of cells) {
    run = c.count ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  // สตรีคปัจจุบัน: นับถอยหลังจากวันนี้ (ถ้าวันนี้ยังไม่ได้เล่น เริ่มนับจากเมื่อวานเพื่อไม่ให้สตรีคขาดทั้งที่วันยังไม่จบ)
  let current = 0;
  let idx = cells.length - 1;
  if (idx >= 0 && !cells[idx].count) idx -= 1;
  while (idx >= 0 && cells[idx].count) {
    current += 1;
    idx -= 1;
  }
  const total = cells.reduce((a, c) => a + c.count, 0);
  const activeDays = cells.filter((c) => c.count).length;
  return { days: cells, total, activeDays, currentStreak: current, longestStreak: longest };
};
