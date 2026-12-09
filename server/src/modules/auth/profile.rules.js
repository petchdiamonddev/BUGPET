// กติกาตรวจข้อมูลโปรไฟล์สาธารณะ แยกเป็นฟังก์ชันล้วนเพื่อทดสอบง่าย

const clean = (v, max) => {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const t = String(v).replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : null;
};

export const cleanDisplayName = (v) => clean(v, 40);
export const cleanLocation = (v) => clean(v, 60);

// เว็บไซต์ต้องเป็น http/https เท่านั้น กันลิงก์ javascript: และข้อมูลแปลกๆ ที่จะไปโผล่เป็นลิงก์บนหน้าโปรไฟล์สาธารณะ
export const cleanWebsite = (v) => {
  if (v === undefined) return undefined;
  if (v === null || String(v).trim() === '') return null;
  let raw = String(v).trim();
  if (raw.length > 200) return { error: 'ลิงก์เว็บไซต์ต้องไม่เกิน 200 ตัวอักษร' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { error: 'ลิงก์เว็บไซต์ไม่ถูกต้อง' };
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) {
    return { error: 'ลิงก์เว็บไซต์ต้องขึ้นต้นด้วย http:// หรือ https:// และไม่มีชื่อผู้ใช้/รหัสผ่านในลิงก์' };
  }
  return url.toString();
};

// รูปประจำตัวเก็บเป็นรหัสสั้น p:<seed>:<hue> ไม่รับไฟล์/URL จากผู้ใช้ จึงไม่มีความเสี่ยงเรื่องเนื้อหาหรือการติดตาม
export const cleanAvatar = (v) => {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const m = /^p:(\d{1,6}):(\d{1,3})$/.exec(String(v));
  if (!m || Number(m[2]) > 359) return { error: 'รูปประจำตัวไม่ถูกต้อง' };
  return String(v);
};
