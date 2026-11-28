// กฎของเซสชัน refresh token (ไม่แตะ DB เพื่อให้เทสต์ง่าย)

// refresh ซ้อนกันภายในช่วงนี้ (เช่น 2 แท็บ หรือ React StrictMode) ไม่ถือว่าเป็นการขโมย token
export const REFRESH_GRACE_MS = 30 * 1000;

// จำนวนอุปกรณ์ที่ล็อกอินพร้อมกันได้ ถ้าเกินจะตัดเซสชันที่เก่าสุดออก
export const MAX_SESSIONS_PER_USER = 5;

/**
 * ตัดสินว่า refresh token ที่ส่งมาควรทำอะไร
 * - ROTATE  : ถูกต้อง ออก token ใหม่และหมุนเวียนได้
 * - GRACE   : เป็น token ใบก่อนหน้าที่เพิ่งถูกหมุนเวียน ให้ access token ใหม่แต่ไม่หมุนซ้ำ
 * - REUSE   : ใช้ token เก่าซ้ำเกินช่วงผ่อนผัน ถือว่าน่าสงสัย
 * - EXPIRED / MISSING : หมดอายุ หรือไม่มีเซสชันนี้แล้ว
 */
export const evaluateRefresh = (session, tokenHash, now = Date.now(), graceMs = REFRESH_GRACE_MS) => {
  if (!session) return 'MISSING';
  if (session.expiresAt.getTime() <= now) return 'EXPIRED';
  if (session.tokenHash === tokenHash) return 'ROTATE';

  const withinGrace =
    session.rotatedAt && now - session.rotatedAt.getTime() <= graceMs;
  if (session.prevTokenHash && session.prevTokenHash === tokenHash && withinGrace) {
    return 'GRACE';
  }

  return 'REUSE';
};
