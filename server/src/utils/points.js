import { prisma } from '../config/prisma.js';

const sum = (rows, pick) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);

/**
 * คำนวณคะแนนรวมของผู้ใช้ใหม่ = คะแนนจากด่านที่แก้แล้ว + โบนัสจาก badge ที่ได้
 * เรียกหลังมีการลบ solve, ลบด่าน หรือแก้คะแนนด่าน เพื่อไม่ให้คะแนนใน users.points คลาดเคลื่อน
 */
export const recalcUserPoints = async (userIds, db = prisma) => {
  const ids = [...new Set(userIds)].filter(Number.isInteger);

  for (const userId of ids) {
    const [solves, badges] = await Promise.all([
      db.solve.findMany({
        where: { userId },
        select: { lab: { select: { points: true } } },
      }),
      db.userBadge.findMany({
        where: { userId },
        select: { badge: { select: { points: true } } },
      }),
    ]);

    const total = sum(solves, (s) => s.lab?.points) + sum(badges, (b) => b.badge?.points);
    await db.user.updateMany({ where: { id: userId }, data: { points: total } });
  }

  return ids.length;
};
