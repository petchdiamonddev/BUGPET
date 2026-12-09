import { prisma } from '../../config/prisma.js';
import { logger } from '../../config/logger.js';
import { LOGIN_EVENT_RETENTION_DAYS } from '../../config/legal.js';

// ลบประวัติเข้าสู่ระบบ (รวม IP) ที่เก่ากว่ากำหนด ตามนโยบายความเป็นส่วนตัว (เก็บไม่เกิน 90 วัน)
export async function pruneLoginEvents(now = new Date()) {
  const cutoff = new Date(now.getTime() - LOGIN_EVENT_RETENTION_DAYS * 24 * 3600 * 1000);
  const { count } = await prisma.loginEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  if (count) logger.info({ msg: 'Pruned login events', count });
  return count;
}
