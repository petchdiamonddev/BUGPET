import bcrypt from 'bcrypt';
import { prisma } from '../../config/prisma.js';
import { labsService } from '../labs/labs.service.js';
import { instancesService } from '../instances/instances.service.js';
import { logger } from '../../config/logger.js';
import { notFound, badRequest } from '../../utils/errors.js';
import { checkPassword } from '../../utils/password.js';
import { recalcUserPoints } from '../../utils/points.js';
import { audit } from '../audit/audit.service.js';
import { riskSignals, FAST_SOLVE_SECONDS } from './risk.rules.js';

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
          lastLoginIp: true,
          failedLogins: true,
          termsAcceptedAt: true,
          avatar: true,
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
        avatar: u.avatar,
        lastLoginIp: u.lastLoginIp,
        failedLogins: u.failedLogins,
        termsAcceptedAt: u.termsAcceptedAt,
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
    // แอดมินด้วยกันแตะต้องกันไม่ได้ (เหมือนลบ/รีเซ็ตรหัสผ่าน) กันบัญชีแอดมินหนึ่งบัญชีที่ถูกยึดไปล้างแอดมินคนอื่น
    if (target.role === 'ADMIN') throw badRequest('ไม่สามารถแก้สิทธิ์หรือระงับบัญชี ADMIN ผ่านหน้าจัดการได้ ต้องให้ผู้ดูแลเซิร์ฟเวอร์แก้ในฐานข้อมูลโดยตรง', 'ADMIN_PROTECTED');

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
      await instancesService.stopWhere({ userId: id }, 'USER_BANNED');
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

  // ข้อมูลผู้ใช้เชิงลึกเพื่อความปลอดภัย การเปิดดูถูกบันทึกลง audit log ทุกครั้ง
  async getUser(req, res) {
    const id = Number(req.params.id);
    const since24h = new Date(Date.now() - 24 * 3600 * 1000);
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true, username: true, email: true, role: true, points: true, bio: true,
        displayName: true, avatar: true, location: true, website: true, isBanned: true,
        lastLoginAt: true, createdAt: true,
        registeredIp: true, lastLoginIp: true, failedLogins: true,
        termsAcceptedAt: true, termsVersion: true,
        solves: {
          select: {
            labId: true, solvedAt: true, hintsUsed: true,
            lab: { select: { id: true, title: true, difficulty: true, points: true } },
          },
          orderBy: { solvedAt: 'desc' },
        },
        badges: {
          select: { earnedAt: true, badge: { select: { id: true, name: true, tier: true, points: true } } },
          orderBy: { earnedAt: 'desc' },
        },
        sessions: {
          where: { expiresAt: { gt: new Date() } },
          select: { id: true, createdAt: true, rotatedAt: true, userAgent: true, ip: true },
          orderBy: { createdAt: 'desc' },
        },
        loginEvents: {
          select: { id: true, success: true, reason: true, ip: true, userAgent: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        _count: { select: { hintUnlocks: true, labInstances: true } },
      },
    });
    if (!user) throw notFound('ไม่พบผู้ใช้งานรายนี้');

    // บัญชีอื่นที่เคยเข้าสู่ระบบสำเร็จจาก IP เดียวกัน (สัญญาณบัญชีซ้ำ/ใช้ร่วมกัน)
    const ips = [...new Set([user.registeredIp, user.lastLoginIp, ...user.loginEvents.map((e) => e.ip)].filter(Boolean))];
    const [sharedEvents, failed24h, instances] = await Promise.all([
      ips.length
        ? prisma.loginEvent.findMany({
            where: { ip: { in: ips }, userId: { not: id }, success: true },
            distinct: ['userId'],
            select: { ip: true, user: { select: { id: true, username: true } } },
            take: 20,
          })
        : [],
      prisma.loginEvent.count({ where: { userId: id, success: false, createdAt: { gte: since24h } } }),
      user.solves.length
        ? prisma.labInstance.findMany({
            where: { userId: id, labId: { in: user.solves.map((s) => s.labId) } },
            select: { labId: true, startedAt: true },
            orderBy: { startedAt: 'asc' },
          })
        : [],
    ]);
    const sharedIpUsers = sharedEvents.filter((e) => e.user).map((e) => ({ ...e.user, ip: e.ip }));

    // แก้ lab ได้เร็วผิดปกติ: เวลาแก้ − เวลาเริ่มอินสแตนซ์แรกของ lab นั้น
    const firstStart = new Map();
    for (const inst of instances) if (!firstStart.has(inst.labId)) firstStart.set(inst.labId, inst.startedAt);
    const fastSolves = user.solves.filter((s) => {
      const st = firstStart.get(s.labId);
      return st && (s.solvedAt - st) / 1000 < FAST_SOLVE_SECONDS;
    }).length;

    const risk = riskSignals({
      failedLogins: user.failedLogins,
      failed24h,
      sharedIpUsers: sharedIpUsers.length,
      fastSolves,
      isBanned: user.isBanned,
      noConsent: !user.termsAcceptedAt,
    });

    await audit(req.user, 'user.view', { targetType: 'user', targetId: id, detail: { username: user.username } });

    const { solves, badges, sessions, loginEvents, _count, ...profile } = user;
    res.status(200).json({
      success: true,
      data: {
        ...profile,
        activeSessions: sessions.length,
        sessions,
        loginEvents,
        sharedIpUsers,
        failed24h,
        fastSolves,
        hintsUsed: _count.hintUnlocks,
        instancesStarted: _count.labInstances,
        risk,
        solves: solves.map((s) => ({ solvedAt: s.solvedAt, hintsUsed: s.hintsUsed, ...s.lab })),
        badges: badges.map((b) => ({ earnedAt: b.earnedAt, ...b.badge })),
      },
    });
  }

  // ภาพรวมความปลอดภัย: ล็อกอินสำเร็จ/ล้มเหลว, IP ที่ล็อกอินผิดบ่อย, IP ที่ใช้หลายบัญชี
  async getSecurityOverview(req, res) {
    const now = Date.now();
    const d1 = new Date(now - 24 * 3600 * 1000);
    const d7 = new Date(now - 7 * 24 * 3600 * 1000);
    const [failed24h, success24h, failed7d, success7d, banned, noConsent, failingIps, sharedRaw, lockRisk] = await Promise.all([
      prisma.loginEvent.count({ where: { success: false, createdAt: { gte: d1 } } }),
      prisma.loginEvent.count({ where: { success: true, createdAt: { gte: d1 } } }),
      prisma.loginEvent.count({ where: { success: false, createdAt: { gte: d7 } } }),
      prisma.loginEvent.count({ where: { success: true, createdAt: { gte: d7 } } }),
      prisma.user.count({ where: { isBanned: true } }),
      prisma.user.count({ where: { termsAcceptedAt: null } }),
      prisma.loginEvent.groupBy({
        by: ['ip'],
        where: { success: false, createdAt: { gte: d7 }, ip: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { ip: 'desc' } },
        take: 10,
      }),
      prisma.loginEvent.findMany({
        where: { success: true, createdAt: { gte: d7 }, ip: { not: null }, userId: { not: null } },
        distinct: ['ip', 'userId'],
        select: { ip: true, user: { select: { id: true, username: true } } },
        take: 500,
      }),
      prisma.user.findMany({
        where: { failedLogins: { gte: 3 } },
        select: { id: true, username: true, failedLogins: true, lastLoginAt: true },
        orderBy: { failedLogins: 'desc' },
        take: 10,
      }),
    ]);

    const byIp = new Map();
    for (const e of sharedRaw) {
      if (!e.user) continue;
      if (!byIp.has(e.ip)) byIp.set(e.ip, []);
      byIp.get(e.ip).push(e.user);
    }
    const sharedIps = [...byIp.entries()]
      .filter(([, users]) => users.length >= 2)
      .map(([ip, users]) => ({ ip, users }))
      .sort((a, b) => b.users.length - a.users.length)
      .slice(0, 10);

    res.status(200).json({
      success: true,
      data: {
        failed24h, success24h, failed7d, success7d, banned, noConsent,
        failingIps: failingIps.map((r) => ({ ip: r.ip, count: r._count._all })),
        sharedIps,
        atRiskUsers: lockRisk,
      },
    });
  }

  async listLoginEvents(req, res) {
    const { success, ip, page = 1, limit = 30 } = req.validQuery ?? {};
    const where = {
      ...(success ? { success: success === 'true' } : {}),
      ...(ip ? { ip: { contains: ip } } : {}),
    };
    const [total, items] = await Promise.all([
      prisma.loginEvent.count({ where }),
      prisma.loginEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, identifier: true, success: true, reason: true, ip: true, userAgent: true, createdAt: true,
          user: { select: { id: true, username: true } },
        },
      }),
    ]);
    res.status(200).json({ success: true, data: items, meta: { total, page, pages: Math.max(1, Math.ceil(total / limit)) } });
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

    // ปิดคอนเทนเนอร์ก่อน เพราะแถว instance จะถูกลบตาม cascade แล้วเราจะตามไม่เจอ
    await instancesService.stopWhere({ userId: id }, 'USER_DELETED');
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
