import bcrypt from 'bcrypt';
import { prisma } from '../../config/prisma.js';
import { labsService } from '../labs/labs.service.js';
import { logger } from '../../config/logger.js';
import { notFound, badRequest } from '../../utils/errors.js';
import { checkPassword } from '../../utils/password.js';
import { recalcUserPoints } from '../../utils/points.js';
import { audit } from '../audit/audit.service.js';

const ADMIN_PROTECTED_MESSAGE = 'บัญชี ADMIN ต้องลดสิทธิ์เป็น USER ก่อนจึงจะทำรายการนี้ได้';

class AdminController {
  async getDashboardStats(req, res) {
    const [totalUsers, bannedUsers, totalLabs, activeLabs, totalSolves] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { isBanned: true } }),
        prisma.lab.count(),
        prisma.lab.count({ where: { isActive: true } }),
        prisma.solve.count(),
      ]);

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        bannedUsers,
        totalLabs,
        activeLabs,
        totalSolves,
      },
    });
  }

  async getAllUsers(req, res) {
    const { search, role, banned, page = 1, limit = 50 } = req.validQuery ?? {};

    const where = {
      ...(role ? { role } : {}),
      ...(banned ? { isBanned: banned === 'true' } : {}),
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, users, labCount] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
          points: true,
          isBanned: true,
          lastLoginAt: true,
          createdAt: true,
          _count: { select: { solves: true } },
        },
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.lab.count({ where: { isActive: true } }),
    ]);

    res.status(200).json({
      success: true,
      data: users.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        role: u.role,
        points: u.points,
        isBanned: u.isBanned,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        solvesCount: u._count.solves,
        progress: labCount > 0 ? Math.round((u._count.solves / labCount) * 100) : 0,
      })),
      meta: { total, page, pages: Math.max(1, Math.ceil(total / limit)), labCount },
    });
  }

  async updateUser(req, res) {
    const id = Number(req.params.id);
    const { role, isBanned } = req.body;

    // ความปลอดภัย: ป้องกันไม่ให้ Admin เปลี่ยนสิทธิ์หรือสั่งแบนตัวเอง
    if (id === req.user.id && (role || isBanned !== undefined)) {
      throw badRequest('ไม่สามารถเปลี่ยนสิทธิ์หรือระงับบัญชีของตัวเองได้', 'SELF_MODIFICATION');
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw notFound('ไม่พบผู้ใช้งานรายนี้');

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        ...(role ? { role } : {}),
        ...(typeof isBanned === 'boolean' ? { isBanned } : {}),
      },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        isBanned: true,
        points: true,
      },
    });

    // หากสั่งแบน ให้ยกเลิกเซสชันทุกอุปกรณ์ของ User คนนั้นทันที
    if (isBanned === true) {
      await prisma.refreshSession.deleteMany({ where: { userId: id } });
    }

    await audit(req.user, isBanned === true ? 'user.ban' : isBanned === false ? 'user.unban' : 'user.update', {
      targetType: 'user', targetId: id, detail: { username: updatedUser.username, role, isBanned },
    });
    logger.info({
      msg: 'Admin updated user',
      adminId: req.user.id,
      targetId: updatedUser.id,
      role: updatedUser.role,
      isBanned: updatedUser.isBanned,
    });

    res.status(200).json({
      success: true,
      message: 'อัปเดตข้อมูลผู้ใช้งานเรียบร้อยแล้ว',
      data: updatedUser,
    });
  }

  async getUser(req, res) {
    const id = Number(req.params.id);
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        points: true,
        bio: true,
        isBanned: true,
        lastLoginAt: true,
        createdAt: true,
        solves: {
          select: {
            solvedAt: true,
            lab: { select: { id: true, title: true, difficulty: true, points: true } },
          },
          orderBy: { solvedAt: 'desc' },
        },
        badges: {
          select: { earnedAt: true, badge: { select: { id: true, name: true, tier: true, points: true } } },
          orderBy: { earnedAt: 'desc' },
        },
        _count: { select: { sessions: { where: { expiresAt: { gt: new Date() } } } } },
      },
    });
    if (!user) throw notFound('ไม่พบผู้ใช้งานรายนี้');

    const { solves, badges, _count, ...profile } = user;
    res.status(200).json({
      success: true,
      data: {
        ...profile,
        activeSessions: _count.sessions,
        solves: solves.map((s) => ({ solvedAt: s.solvedAt, ...s.lab })),
        badges: badges.map((b) => ({ earnedAt: b.earnedAt, ...b.badge })),
      },
    });
  }

  async deleteUser(req, res) {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      throw badRequest('ไม่สามารถลบบัญชีของตัวเองได้', 'SELF_MODIFICATION');
    }

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, role: true },
    });
    if (!target) throw notFound('ไม่พบผู้ใช้งานรายนี้');
    if (target.role === 'ADMIN') throw badRequest(ADMIN_PROTECTED_MESSAGE, 'ADMIN_PROTECTED');

    // solves, badges, instances, sessions ถูกลบตามด้วย onDelete: Cascade
    await prisma.user.delete({ where: { id } });

    await audit(req.user, 'user.delete', { targetType: 'user', targetId: id, detail: { username: target.username } });
    logger.info({ msg: 'Admin deleted user', adminId: req.user.id, targetId: id, username: target.username });
    res.status(200).json({ success: true, message: 'ลบผู้ใช้งานเรียบร้อยแล้ว', data: { id } });
  }

  async resetUserPassword(req, res) {
    const id = Number(req.params.id);
    const { newPassword } = req.body;

    if (id === req.user.id) {
      throw badRequest('รหัสผ่านของตัวเองให้เปลี่ยนจากหน้าโปรไฟล์', 'SELF_MODIFICATION');
    }

    const problem = checkPassword(newPassword);
    if (problem) throw badRequest(problem, 'VALIDATION_ERROR');

    const target = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!target) throw notFound('ไม่พบผู้ใช้งานรายนี้');
    if (target.role === 'ADMIN') throw badRequest(ADMIN_PROTECTED_MESSAGE, 'ADMIN_PROTECTED');

    await prisma.user.update({
      where: { id },
      data: { password: await bcrypt.hash(String(newPassword), 12) },
    });
    // บังคับให้ล็อกอินใหม่ทุกอุปกรณ์
    await prisma.refreshSession.deleteMany({ where: { userId: id } });

    await audit(req.user, 'user.reset_password', { targetType: 'user', targetId: id });
    logger.info({ msg: 'Admin reset user password', adminId: req.user.id, targetId: id });
    res.status(200).json({ success: true, message: 'รีเซ็ตรหัสผ่านเรียบร้อยแล้ว ผู้ใช้ต้องล็อกอินใหม่' });
  }

  // ล้างผลการแก้ด่านของผู้ใช้ (ทั้งหมด หรือเฉพาะด่านที่ระบุ) แล้วคำนวณคะแนนใหม่
  async clearUserSolves(req, res) {
    const id = Number(req.params.id);
    const labId = req.params.labId ? Number(req.params.labId) : null;

    const target = await prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!target) throw notFound('ไม่พบผู้ใช้งานรายนี้');

    const { count } = await prisma.solve.deleteMany({
      where: { userId: id, ...(labId ? { labId } : {}) },
    });
    if (labId && count === 0) throw notFound('ผู้ใช้รายนี้ยังไม่ได้แก้โจทย์แล็บนี้');

    await recalcUserPoints([id]);

    await audit(req.user, 'user.clear_solves', { targetType: 'user', targetId: id, detail: { labId, deleted: count } });
    logger.info({ msg: 'Admin cleared user solves', adminId: req.user.id, targetId: id, labId, deleted: count });
    res.status(200).json({
      success: true,
      message: labId ? 'ล้างผลโจทย์แล็บนี้ของผู้ใช้แล้ว' : 'ล้างผลการแก้โจทย์ทั้งหมดของผู้ใช้แล้ว',
      data: { deleted: count },
    });
  }

  async listLabs(req, res) {
    const labs = await labsService.adminListLabs(req.validQuery ?? {});
    res.status(200).json({ success: true, data: labs });
  }

  async getLab(req, res) {
    const lab = await labsService.adminGetLab(Number(req.params.id));
    res.status(200).json({ success: true, data: lab });
  }

  async getLabSolvers(req, res) {
    const labId = Number(req.params.id);
    const lab = await prisma.lab.findUnique({ where: { id: labId }, select: { id: true } });
    if (!lab) throw notFound('ไม่พบโจทย์แล็บนี้');

    const solves = await prisma.solve.findMany({
      where: { labId },
      select: {
        solvedAt: true,
        user: { select: { id: true, username: true, email: true } },
      },
      orderBy: { solvedAt: 'asc' },
    });

    res.status(200).json({
      success: true,
      data: solves.map((s, i) => ({ order: i + 1, solvedAt: s.solvedAt, user: s.user })),
    });
  }

  async resetLab(req, res) {
    const result = await labsService.resetLabSolves(Number(req.params.id));
    await audit(req.user, 'lab.reset', { targetType: 'lab', targetId: req.params.id, detail: { affectedUsers: result.affectedUsers } });
    res.status(200).json({ success: true, message: result.message, data: result });
  }
}

export default new AdminController();
