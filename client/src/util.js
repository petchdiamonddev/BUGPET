export const DIFF = { EASY: 'easy', MEDIUM: 'medium', HARD: 'hard' };
export const DIFF_TH = { EASY: 'ง่าย', MEDIUM: 'ปานกลาง', HARD: 'ยาก' };
export const fmt = (n) => Number(n ?? 0).toLocaleString('en-US');

export const ago = (d) => {
  if (!d) return 'ยังไม่เคย';
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'เมื่อสักครู่';
  if (s < 3600) return `${Math.floor(s / 60)} นาทีก่อน`;
  if (s < 86400) return `${Math.floor(s / 3600)} ชม.ก่อน`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} วันก่อน`;
  return new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
};

export const dateTh = (d) =>
  d ? new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) : '-';

// ความแข็งแรงของรหัสผ่าน 0-4 และเงื่อนไขทีละข้อ
export const pwRules = (p) => [
  [p.length >= 8, 'อย่างน้อย 8 ตัวอักษร'],
  [/[a-z]/.test(p) && /[A-Z]/.test(p), 'มีตัวพิมพ์เล็กและใหญ่'],
  [/\d/.test(p), 'มีตัวเลข'],
  [/[^A-Za-z0-9]/.test(p) || p.length >= 14, 'มีสัญลักษณ์ หรือยาวตั้งแต่ 14 ตัว'],
];
export const pwScore = (p) => (p ? pwRules(p).filter((r) => r[0]).length : 0);
