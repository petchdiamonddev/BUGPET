import crypto from 'crypto';
import { prisma } from '../../config/prisma.js';
import { badgesService } from '../badges/badges.service.js';
import { logger } from '../../config/logger.js';
import { badRequest, notFound } from '../../utils/errors.js';
import { solvePoints, penaltyPercent } from '../../utils/hints.js';

class SolvesService {
  /**
   * ตรวจสอบ Flag แบบป้องกัน Timing Attack (Constant-time comparison)
   */
  async submitFlag(user, labId, submittedFlag) {
    const lab = await prisma.lab.findUnique({ where: { id: labId } });

    if (!lab || !lab.isActive) {
      throw notFound('ไม่พบโจทย์แล็บนี้ หรือโจทย์ถูกปิดใช้งานอยู่');
    }

    const existingSolve = await prisma.solve.findUnique({
      where: { userId_labId: { userId: user.id, labId } },
    });
    if (existingSolve) {
      throw badRequest('คุณเคยพิชิตโจทย์แล็บนี้ไปแล้ว', 'ALREADY_SOLVED', {
        solvedAt: existingSolve.solvedAt,
      });
    }

    // โหมด docker: รับเฉพาะ flag ที่สุ่มให้อินสแตนซ์ของผู้ใช้คนนี้เอง (flag ตายตัวใน DB ไม่ถูกใช้ตรวจ)
    // จึงลอกคำตอบจากคนอื่นไม่ได้ โหมด dev ไม่มีคอนเทนเนอร์จริงจึงใช้ Lab.flag เหมือนเดิม
    let accepted = [lab.flag];
    if (process.env.INSTANCE_DRIVER === 'docker' && lab.dockerImage) {
      const rows = await prisma.labInstance.findMany({
        where: { userId: user.id, labId, flag: { not: null } },
        select: { flag: true },
      });
      accepted = rows.map((r) => r.flag);
    }

    // ป้องกัน Timing Attack ด้วย crypto.timingSafeEqual
    const submittedBuf = Buffer.from(String(submittedFlag ?? '').trim());
    const isCorrect = accepted.some((f) => {
      const expectedBuf = Buffer.from(f.trim());
      return submittedBuf.length === expectedBuf.length && crypto.timingSafeEqual(submittedBuf, expectedBuf);
    });

    if (!isCorrect) {
      return {
        success: false,
        isCorrect: false,
        code: 'WRONG_FLAG',
        message: 'Flag ไม่ถูกต้อง กรุณาตรวจสอบคำตอบอีกครั้ง',
      };
    }

    // คำใบ้ที่เปิดไปแล้วหักคะแนนด่านข้อละ 10%
    const hintsUsed = await prisma.hintUnlock.count({ where: { userId: user.id, labId } });
    const earned = solvePoints(lab.points, hintsUsed);

    // บันทึกผลการแก้โจทย์และเพิ่มคะแนนแบบ Atomic Transaction
    let solveRecord;
    let updatedUser;
    try {
      [solveRecord, updatedUser] = await prisma.$transaction([
        prisma.solve.create({
          data: { userId: user.id, labId, hintsUsed },
          select: { solvedAt: true },
        }),
        prisma.user.update({
          where: { id: user.id },
          data: { points: { increment: earned } },
          select: { id: true, username: true, points: true },
        }),
      ]);
    } catch (err) {
      // ส่ง flag ถูกพร้อมกันสองคำขอ: อีกคำขอบันทึกไปก่อนแล้ว (ชน unique userId+labId)
      if (err?.code === 'P2002') {
        throw badRequest('คุณเคยพิชิตโจทย์แล็บนี้ไปแล้ว', 'ALREADY_SOLVED');
      }
      throw err;
    }

    logger.info({ msg: 'Lab solved', userId: user.id, labId, pointsAwarded: earned, hintsUsed });

    // ตรวจสอบและมอบเหรียญรางวัล (Badges)
    const newBadges = await badgesService.checkAndAwardBadges(user.id);
    const bonusPoints = newBadges.reduce((sum, b) => sum + (b.points ?? 0), 0);

    const freshUser =
      bonusPoints > 0
        ? await prisma.user.findUnique({ where: { id: user.id }, select: { points: true } })
        : updatedUser;

    const solverCount = await prisma.solve.count({ where: { labId } });

    return {
      success: true,
      isCorrect: true,
      code: 'SOLVED',
      message: 'ยินดีด้วย! คุณพิชิตโจทย์แล็บนี้สำเร็จ',
      earnedPoints: earned,
      labPoints: lab.points,
      hintsUsed,
      penaltyPercent: penaltyPercent(hintsUsed),
      bonusPoints,
      totalPoints: freshUser?.points ?? updatedUser.points,
      solvedAt: solveRecord.solvedAt,
      solverCount,
      isFirstBlood: solverCount === 1,
      newBadges,
      user: { id: user.id, username: user.username },
    };
  }

  async getUserSolves(userId) {
    const solves = await prisma.solve.findMany({
      where: { userId },
      select: {
        solvedAt: true,
        hintsUsed: true,
        lab: { select: { id: true, title: true, difficulty: true, points: true, tags: true } },
      },
      orderBy: { solvedAt: 'desc' },
    });

    return solves.map((s) => ({
      labId: s.lab.id,
      title: s.lab.title,
      difficulty: s.lab.difficulty,
      points: solvePoints(s.lab.points, s.hintsUsed),
      tags: s.lab.tags,
      solvedAt: s.solvedAt,
    }));
  }
}

export const solvesService = new SolvesService();
