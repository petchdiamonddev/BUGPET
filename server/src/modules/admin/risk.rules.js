// สัญญาณเสี่ยงของบัญชี ให้แอดมินใช้ประกอบการตัดสินใจ ไม่ใช่คำตัดสิน (ผู้ใช้ที่ใช้ Wi-Fi เดียวกัน เช่นในห้องเรียน ก็ IP ซ้ำได้)

export const FAST_SOLVE_SECONDS = 60;

export const riskSignals = ({ failedLogins, failed24h, sharedIpUsers, fastSolves, isBanned, noConsent }) => {
  const out = [];
  if (failed24h >= 5) out.push({ level: 'high', code: 'MANY_FAILED_LOGINS', text: `ล็อกอินผิด ${failed24h} ครั้งใน 24 ชั่วโมง อาจถูกเดารหัสผ่าน` });
  else if (failedLogins >= 3) out.push({ level: 'medium', code: 'FAILED_LOGINS', text: `ล็อกอินผิดติดกัน ${failedLogins} ครั้งตั้งแต่เข้าสำเร็จครั้งล่าสุด` });
  if (sharedIpUsers >= 3) out.push({ level: 'high', code: 'SHARED_IP_MANY', text: `มี ${sharedIpUsers} บัญชีใช้ IP เดียวกัน อาจเป็นหลายบัญชีของคนเดียว` });
  else if (sharedIpUsers >= 1) out.push({ level: 'low', code: 'SHARED_IP', text: `มี ${sharedIpUsers} บัญชีอื่นใช้ IP เดียวกัน (อาจเป็นเครือข่ายร่วม เช่นห้องเรียน)` });
  if (fastSolves >= 2) out.push({ level: 'medium', code: 'FAST_SOLVES', text: `ผ่าน ${fastSolves} ด่านภายใน ${FAST_SOLVE_SECONDS} วินาทีหลังเริ่มด่าน อาจได้ flag จากที่อื่น` });
  if (isBanned) out.push({ level: 'info', code: 'BANNED', text: 'บัญชีนี้ถูกระงับอยู่' });
  if (noConsent) out.push({ level: 'info', code: 'NO_CONSENT', text: 'ยังไม่เคยยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวฉบับปัจจุบัน' });
  return out;
};
