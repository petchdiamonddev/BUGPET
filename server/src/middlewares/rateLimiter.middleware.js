import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

// ล็อกอินพลาดซ้ำ: นับเฉพาะคำขอที่ไม่สำเร็จ แยกตาม IP + ชื่อผู้ใช้
// (คนละบัญชีบน IP เดียวกัน เช่น wifi ห้องเรียน จะไม่ล็อกกันเอง)
const loginIdentifier = (req) =>
  String(req.body?.identifier || req.body?.username || req.body?.email || '')
    .trim()
    .toLowerCase()
    .slice(0, 120);

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${loginIdentifier(req)}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'พยายามเข้าสู่ระบบถี่เกินไป กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง',
  },
});

// กันเดารหัสผ่านหลายบัญชีจาก IP เดียว (หลวมกว่าตัวบน เผื่อหลายคนใช้เน็ตเดียวกัน)
export const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'พยายามเข้าสู่ระบบถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
  },
});

// จำกัดการสมัครสมาชิก: ไม่เกิน 20 บัญชีต่อ 1 ชั่วโมงต่อ IP (เผื่อสมัครพร้อมกันในห้องเรียน)
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'มีการสมัครสมาชิกถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
  },
});

// จำกัดการ Refresh Token: ไม่เกิน 30 ครั้งต่อ 15 นาที
export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'ส่งคำขอต่ออายุเซสชันบ่อยเกินไป กรุณารอสักครู่',
  },
});

// ป้องกัน Brute-forcing Flag: ส่ง Flag ได้ไม่เกิน 10 ครั้งต่อ 1 นาที
export const submitFlagLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'FLAG_SUBMIT_LIMIT',
    message: 'ส่งคำตอบบ่อยเกินไป กรุณารอ 1 นาทีก่อนส่งใหม่อีกครั้ง',
  },
});

// ทั่วไปสำหรับ Public API: ป้องกัน DoS / Scraper
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'RATE_LIMITED',
    message: 'คำขอถี่เกินไป กรุณารอสักครู่',
  },
});
