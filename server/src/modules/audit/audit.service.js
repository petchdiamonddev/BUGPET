import { prisma } from '../../config/prisma.js';
import { logger } from '../../config/logger.js';

// บันทึกการกระทำของแอดมิน ถ้าบันทึกไม่ได้ต้องไม่ทำให้คำขอหลักล้ม
export const audit = async (actor, action, { targetType, targetId, detail } = {}) => {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actor?.id ?? null,
        actorName: actor?.username ?? 'system',
        action,
        targetType: targetType ?? null,
        targetId: targetId != null ? String(targetId) : null,
        detail: detail ?? undefined,
      },
    });
  } catch (err) {
    logger.error({ msg: 'Audit log failed', action, error: err.message });
  }
};
