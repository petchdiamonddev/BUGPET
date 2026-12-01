import { prisma } from '../../config/prisma.js';
import { notFound, conflict } from '../../utils/errors.js';
import { penaltyPercent, solvePoints } from '../../utils/hints.js';

const getLab = async (labId) => {
  const lab = await prisma.lab.findUnique({
    where: { id: labId },
    select: { id: true, points: true, hints: true, isActive: true },
  });
  if (!lab || !lab.isActive) throw notFound('ไม่พบโจทย์แล็บนี้ หรือโจทย์ถูกปิดใช้งานอยู่');
  return lab;
};

// ข้อความของคำใบ้ส่งให้เฉพาะข้อที่ผู้ใช้เปิดแล้วเท่านั้น
const view = (lab, unlockedSet) => {
  const used = unlockedSet.size;
  return {
    hints: lab.hints.map((text, index) => ({
      index,
      unlocked: unlockedSet.has(index),
      text: unlockedSet.has(index) ? text : null,
    })),
    hintsUsed: used,
    penaltyPercent: penaltyPercent(used),
    pointsNow: solvePoints(lab.points, used),
    pointsIfNextHint: solvePoints(lab.points, used + 1),
  };
};

class HintsService {
  async list(userId, labId) {
    const lab = await getLab(labId);
    const rows = await prisma.hintUnlock.findMany({ where: { userId, labId }, select: { hintIndex: true } });
    return view(lab, new Set(rows.map((r) => r.hintIndex)));
  }

  async unlock(userId, labId, index) {
    const lab = await getLab(labId);
    if (index >= lab.hints.length) throw notFound('ไม่พบคำใบ้ข้อนี้');

    const solved = await prisma.solve.findUnique({ where: { userId_labId: { userId, labId } } });
    if (solved) throw conflict('คุณพิชิตด่านนี้แล้ว ไม่ต้องใช้คำใบ้', 'ALREADY_SOLVED');

    await prisma.hintUnlock.upsert({
      where: { userId_labId_hintIndex: { userId, labId, hintIndex: index } },
      create: { userId, labId, hintIndex: index },
      update: {},
    });
    return this.list(userId, labId);
  }
}

export const hintsService = new HintsService();
