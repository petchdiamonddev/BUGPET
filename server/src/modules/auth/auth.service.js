import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/prisma.js';
import {
  REFRESH_SECRET,
  signAccessToken,
  signRefreshToken,
} from '../../middlewares/auth.middleware.js';
import { evaluateRefresh, MAX_SESSIONS_PER_USER } from './session.rules.js';
import { checkPassword } from '../../utils/password.js';
import { AppError } from '../../utils/errors.js';
import { levelFromPoints } from '../../utils/level.js';
import { randomAvatar } from '../avatars/avatar.rules.js';
import { TERMS_VERSION } from '../../config/legal.js';
import { logger } from '../../config/logger.js';
import { cleanAvatar, cleanDisplayName, cleanLocation, cleanWebsite } from './profile.rules.js';

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ตัดรหัสผ่านและข้อมูลความปลอดภัย (IP, จำนวนครั้งที่ล็อกอินผิด) ออก ไม่ให้หลุดไปกับ response ทั่วไป
const safeUser = (user) => {
  const { password, registeredIp, lastLoginIp, failedLogins, ...safe } = user;
  return { ...safe, level: levelFromPoints(user.points) };
};

// แฮช bcrypt (cost 12) ของค่าสุ่ม ใช้เฉพาะเทียบเวลาเมื่อไม่พบผู้ใช้
const DUMMY_HASH = bcrypt.hashSync(crypto.randomUUID(), 12);

const clip = (v, n) => (v ? String(v).slice(0, n) : null);

// บันทึกประวัติเข้าสู่ระบบ ถ้าบันทึกไม่ได้ต้องไม่ทำให้การล็อกอินล้ม
const recordLogin = async ({ userId, identifier, success, reason, ip, userAgent }) => {
  try {
    await prisma.loginEvent.create({
      data: {
        userId: userId ?? null,
        identifier: String(identifier).slice(0, 64),
        success,
        reason: reason ?? null,
        ip: clip(ip, 64),
        userAgent: clip(userAgent, 255),
      },
    });
  } catch (err) {
    logger.error({ msg: 'Login event failed', error: err.message });
  }
};

// เข้ารหัส Refresh Token แบบ SHA-256 ก่อนเก็บลงฐานข้อมูล เพื่อป้องกัน Token รั่วไหลหาก DB ถูกโจมตี
const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

const expiryOf = (token) => new Date(jwt.decode(token).exp * 1000);

// ลบเซสชันที่หมดอายุ และตัดเซสชันเก่าสุดออกถ้าผู้ใช้ล็อกอินหลายอุปกรณ์เกินกำหนด
const makeRoomForSession = async (userId) => {
  await prisma.refreshSession.deleteMany({
    where: { userId, expiresAt: { lte: new Date() } },
  });

  const sessions = await prisma.refreshSession.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  const excess = sessions.length - (MAX_SESSIONS_PER_USER - 1);
  if (excess > 0) {
    await prisma.refreshSession.deleteMany({
      where: { id: { in: sessions.slice(0, excess).map((s) => s.id) } },
    });
  }
};

class AuthService {
  async register({ username, email, password, acceptTerms, ip }) {
    const cleanUsername = String(username || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanUsername || !cleanEmail || !password) {
      throw new AppError(400, 'VALIDATION_ERROR', 'กรุณากรอกข้อมูลให้ครบถ้วน');
    }

    if (!USERNAME_REGEX.test(cleanUsername)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ชื่อผู้ใช้ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือ _ . - และมีความยาว 3-24 ตัวอักษร');
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รูปแบบอีเมลไม่ถูกต้อง');
    }

    const passwordProblem = checkPassword(password);
    if (passwordProblem) {
      throw new AppError(400, 'VALIDATION_ERROR', passwordProblem);
    }

    // ต้องยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวก่อนสร้างบัญชี (PDPA: ความยินยอมต้องเป็นการกระทำที่ชัดเจน)
    if (acceptTerms !== true) {
      throw new AppError(400, 'TERMS_REQUIRED', 'กรุณายอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัวก่อนสมัครสมาชิก');
    }

    // ตรวจสอบชื่อผู้ใช้และอีเมลซ้ำ
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: cleanEmail },
          { username: { equals: cleanUsername, mode: 'insensitive' } },
        ],
      },
    });

    if (existing) {
      throw new AppError(409, existing.email === cleanEmail ? 'EMAIL_TAKEN' : 'USERNAME_TAKEN', existing.email === cleanEmail ? 'อีเมลนี้ถูกใช้งานไปแล้ว' : 'ชื่อผู้ใช้นี้ถูกใช้งานไปแล้ว');
    }

    // เข้ารหัสผ่านด้วย bcrypt (Cost factor = 12)
    const hashedPassword = await bcrypt.hash(String(password), 12);
    const newUser = await prisma.user.create({
      data: {
        username: cleanUsername,
        email: cleanEmail,
        password: hashedPassword,
        avatar: randomAvatar(),
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
        registeredIp: clip(ip, 64),
      },
    });

    return safeUser(newUser);
  }

  async login({ identifier, password, userAgent, ip }) {
    const cleanIdentifier = String(identifier || '').trim();
    if (!cleanIdentifier || !password) {
      throw new AppError(400, 'VALIDATION_ERROR', 'กรุณากรอกชื่อผู้ใช้/อีเมล และรหัสผ่าน');
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: cleanIdentifier },
          { email: cleanIdentifier.toLowerCase() },
        ],
      },
    });

    // ป้องกัน User Enumeration Attack โดยใช้ข้อความเดียวกันเสมอ
    if (!user) {
      // เทียบกับแฮชหลอกให้ใช้เวลาเท่ากับกรณีรหัสผ่านผิด ไม่งั้นเวลาตอบจะบอกได้ว่าชื่อนี้มีอยู่จริงไหม
      await bcrypt.compare(String(password), DUMMY_HASH);
      await recordLogin({ identifier: cleanIdentifier, success: false, reason: 'UNKNOWN_USER', ip, userAgent });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    const isMatch = await bcrypt.compare(String(password), user.password);
    if (!isMatch) {
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } }).catch(() => {});
      await recordLogin({ userId: user.id, identifier: cleanIdentifier, success: false, reason: 'BAD_PASSWORD', ip, userAgent });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    // เช็คแบนหลังตรวจรหัสผ่าน ไม่ให้คนเดาชื่อผู้ใช้แล้วรู้ว่าบัญชีไหนโดนแบน
    if (user.isBanned) {
      await recordLogin({ userId: user.id, identifier: cleanIdentifier, success: false, reason: 'BANNED', ip, userAgent });
      throw new AppError(403, 'ACCOUNT_BANNED', 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }

    // บันทึกเวลา/IP ที่เข้าใช้งานล่าสุด และรีเซ็ตตัวนับล็อกอินผิด
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), lastLoginIp: clip(ip, 64), failedLogins: 0 },
    });
    await recordLogin({ userId: user.id, identifier: cleanIdentifier, success: true, ip, userAgent });

    // ออก Access Token และ Refresh Token (1 อุปกรณ์ = 1 เซสชัน)
    await makeRoomForSession(user.id);
    const sessionId = crypto.randomUUID();
    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user, sessionId);

    await prisma.refreshSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: expiryOf(refreshToken),
        userAgent: userAgent ? String(userAgent).slice(0, 255) : null,
        ip: clip(ip, 64),
      },
    });

    return {
      user: safeUser(user),
      accessToken,
      refreshToken,
    };
  }

  /**
   * Refresh Token Rotation (RTR) ต่อเซสชัน (อุปกรณ์)
   * - ใช้ token ถูกต้อง: หมุนเวียนออก token ใหม่
   * - ยิง refresh ซ้อนด้วย token ใบก่อนหน้าภายในช่วงผ่อนผัน: ให้แค่ access token ใหม่
   * - ใช้ token เก่าซ้ำเกินช่วงผ่อนผัน: ตัดเซสชันนั้นทิ้ง (เฉพาะอุปกรณ์นั้น)
   */
  async refreshToken(refreshToken) {
    if (!refreshToken) {
      throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'ไม่พบ Refresh Token ในระบบ');
    }

    let payload;
    try {
      payload = jwt.verify(refreshToken, REFRESH_SECRET);
    } catch (jwtErr) {
      const isExpired = jwtErr.name === 'TokenExpiredError';
      throw new AppError(401, isExpired ? 'REFRESH_TOKEN_EXPIRED' : 'REFRESH_TOKEN_INVALID', isExpired ? 'Refresh Token หมดอายุ กรุณาเข้าสู่ระบบใหม่' : 'Refresh Token ไม่ถูกต้อง');
    }

    if (payload.typ !== 'refresh' || !payload.sid) {
      throw new AppError(401, 'REFRESH_TOKEN_INVALID', 'ประเภท Token ไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่');
    }

    const session = await prisma.refreshSession.findUnique({ where: { id: payload.sid } });
    const user = await prisma.user.findUnique({ where: { id: payload.id } });

    if (!user || (session && session.userId !== user.id)) {
      throw new AppError(401, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้ในระบบ');
    }

    if (user.isBanned) {
      throw new AppError(403, 'ACCOUNT_BANNED', 'บัญชีนี้ถูกระงับการใช้งาน');
    }

    const incomingHash = hashToken(refreshToken);
    const decision = evaluateRefresh(session, incomingHash);

    if (decision === 'MISSING' || decision === 'EXPIRED') {
      if (session) await prisma.refreshSession.deleteMany({ where: { id: session.id } });
      throw new AppError(401, 'SESSION_REVOKED', 'เซสชันหมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่');
    }

    if (decision === 'REUSE') {
      await prisma.refreshSession.deleteMany({ where: { id: session.id } });
      throw new AppError(401, 'SESSION_REUSE_DETECTED', 'ตรวจพบความผิดปกติของเซสชัน กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
    }

    const accessToken = signAccessToken(user);

    if (decision === 'GRACE') {
      return { user: safeUser(user), accessToken, refreshToken: null };
    }

    // ROTATE: เปลี่ยน token ใหม่ โดยเช็คว่ายังเป็น token เดิมอยู่ (กันสองคำขอหมุนพร้อมกัน)
    const newRefreshToken = signRefreshToken(user, session.id);
    const rotated = await prisma.refreshSession.updateMany({
      where: { id: session.id, tokenHash: incomingHash },
      data: {
        prevTokenHash: incomingHash,
        tokenHash: hashToken(newRefreshToken),
        rotatedAt: new Date(),
        expiresAt: expiryOf(newRefreshToken),
      },
    });

    if (rotated.count === 0) {
      // อีกคำขอหมุนไปก่อนแล้ว ใช้ access token ใหม่ได้เลย
      return { user: safeUser(user), accessToken, refreshToken: null };
    }

    return { user: safeUser(user), accessToken, refreshToken: newRefreshToken };
  }

  // ออกจากระบบเฉพาะอุปกรณ์นี้
  async logout({ refreshToken }) {
    if (refreshToken) {
      try {
        const payload = jwt.verify(refreshToken, REFRESH_SECRET);
        if (payload.sid) {
          await prisma.refreshSession.deleteMany({
            where: { id: payload.sid, userId: payload.id },
          });
        }
      } catch {
        // token เสียหรือหมดอายุ ถือว่าออกจากระบบแล้ว
      }
    }
    return true;
  }

  // ออกจากระบบทุกอุปกรณ์
  async logoutAll(userId) {
    await prisma.refreshSession.deleteMany({ where: { userId } });
    return true;
  }

  async getMe(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้');
    }
    return safeUser(user);
  }

  async updateProfile(userId, { bio, username, displayName, location, website, avatar }) {
    const cleanBio = bio !== undefined ? (bio ? String(bio).slice(0, 280) : null) : undefined;

    let cleanUsername;
    if (username !== undefined) {
      cleanUsername = String(username).trim();
      if (!USERNAME_REGEX.test(cleanUsername)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'ชื่อผู้ใช้ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือ _ . - และมีความยาว 3-24 ตัวอักษร');
      }
      const taken = await prisma.user.findFirst({
        where: { id: { not: userId }, username: { equals: cleanUsername, mode: 'insensitive' } },
        select: { id: true },
      });
      if (taken) throw new AppError(409, 'USERNAME_TAKEN', 'ชื่อผู้ใช้นี้ถูกใช้งานไปแล้ว');
    }

    const cleanSite = cleanWebsite(website);
    if (cleanSite && typeof cleanSite === 'object') {
      throw new AppError(400, 'VALIDATION_ERROR', cleanSite.error);
    }
    const cleanPic = cleanAvatar(avatar);
    if (cleanPic && typeof cleanPic === 'object') {
      throw new AppError(400, 'VALIDATION_ERROR', cleanPic.error);
    }
    const cleanName = cleanDisplayName(displayName);
    const cleanPlace = cleanLocation(location);

    // เลือกลายใหม่หรือกลับไปใช้ลายอัตโนมัติ = เลิกใช้รูปที่อัปโหลดไว้ ลบรูปเก่าทิ้ง
    if (cleanPic !== undefined) await prisma.avatarImage.deleteMany({ where: { userId } });

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(cleanBio !== undefined ? { bio: cleanBio } : {}),
        ...(cleanUsername !== undefined ? { username: cleanUsername } : {}),
        ...(cleanName !== undefined ? { displayName: cleanName } : {}),
        ...(cleanPlace !== undefined ? { location: cleanPlace } : {}),
        ...(cleanSite !== undefined ? { website: cleanSite } : {}),
        ...(cleanPic !== undefined ? { avatar: cleanPic } : {}),
      },
    });
    return safeUser(user);
  }

  // เปลี่ยนอีเมลต้องยืนยันรหัสผ่าน (ยังไม่มีการส่งอีเมลยืนยัน เพราะระบบยังไม่มีบริการส่งเมล)
  async changeEmail(userId, { email, currentPassword }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รูปแบบอีเมลไม่ถูกต้อง');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้');
    if (!(await bcrypt.compare(String(currentPassword || ''), user.password))) {
      throw new AppError(400, 'WRONG_PASSWORD', 'รหัสผ่านปัจจุบันไม่ถูกต้อง');
    }
    const taken = await prisma.user.findFirst({
      where: { id: { not: userId }, email: cleanEmail },
      select: { id: true },
    });
    if (taken) throw new AppError(409, 'EMAIL_TAKEN', 'อีเมลนี้ถูกใช้งานไปแล้ว');

    const updated = await prisma.user.update({ where: { id: userId }, data: { email: cleanEmail } });
    return safeUser(updated);
  }

  // รายการอุปกรณ์ที่ล็อกอินอยู่ ระบุเครื่องนี้จาก sid ใน refresh cookie
  async listSessions(userId, refreshToken) {
    let currentId = null;
    if (refreshToken) {
      try {
        const payload = jwt.verify(refreshToken, REFRESH_SECRET);
        if (payload.id === userId) currentId = payload.sid;
      } catch {
        // ไม่รู้ว่าเครื่องไหนคือเครื่องนี้
      }
    }
    const sessions = await prisma.refreshSession.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, rotatedAt: true, userAgent: true, ip: true },
    });
    return sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ip: s.ip,
      createdAt: s.createdAt,
      lastActiveAt: s.rotatedAt ?? s.createdAt,
      current: s.id === currentId,
    }));
  }

  async revokeSession(userId, sessionId) {
    const { count } = await prisma.refreshSession.deleteMany({ where: { id: sessionId, userId } });
    if (count === 0) throw new AppError(404, 'NOT_FOUND', 'ไม่พบเซสชันนี้');
    return true;
  }

  // ลบบัญชีตัวเอง ต้องยืนยันด้วยรหัสผ่าน solves/badges/sessions/instances ลบตาม cascade
  // ประวัติเข้าสู่ระบบของตัวเอง (เหมือน security log ของ GitHub) ให้เจ้าของบัญชีสังเกตการเข้าที่ผิดปกติได้
  async listLogins(userId, limit = 20) {
    return prisma.loginEvent.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, success: true, reason: true, ip: true, userAgent: true, createdAt: true },
    });
  }

  // สิทธิในการเข้าถึงและขอรับสำเนาข้อมูลส่วนบุคคล (PDPA มาตรา 30 และ 31) ส่งออกเป็น JSON ไม่รวมรหัสผ่านและ token
  async exportData(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, username: true, email: true, role: true, points: true, bio: true, displayName: true, avatar: true,
        location: true, website: true, createdAt: true, lastLoginAt: true, termsAcceptedAt: true, termsVersion: true,
        registeredIp: true, lastLoginIp: true,
        solves: { select: { solvedAt: true, hintsUsed: true, lab: { select: { id: true, title: true } } } },
        hintUnlocks: { select: { labId: true, hintIndex: true, unlockedAt: true } },
        badges: { select: { earnedAt: true, badge: { select: { name: true } } } },
        sessions: { where: { expiresAt: { gt: new Date() } }, select: { createdAt: true, userAgent: true, ip: true } },
        labInstances: { select: { labId: true, status: true, startedAt: true, stoppedAt: true }, orderBy: { startedAt: 'desc' }, take: 200 },
        loginEvents: { select: { success: true, reason: true, ip: true, userAgent: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 500 },
      },
    });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้');
    return { exportedAt: new Date().toISOString(), note: 'สำเนาข้อมูลส่วนบุคคลของคุณใน BUGPET ไม่รวมรหัสผ่านและ token', ...user };
  }

  async deleteAccount(userId, { password }) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้');
    if (user.role === 'ADMIN') {
      throw new AppError(400, 'ADMIN_PROTECTED', 'บัญชี ADMIN ต้องลดสิทธิ์เป็น USER ก่อนจึงจะลบได้');
    }
    if (!(await bcrypt.compare(String(password || ''), user.password))) {
      throw new AppError(400, 'WRONG_PASSWORD', 'รหัสผ่านไม่ถูกต้อง');
    }
    await prisma.user.delete({ where: { id: userId } });
    return true;
  }

  async changePassword(userId, { currentPassword, newPassword }) {
    const passwordProblem = checkPassword(newPassword);
    if (passwordProblem) {
      throw new AppError(400, 'VALIDATION_ERROR', passwordProblem);
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้');
    }

    const isMatch = await bcrypt.compare(String(currentPassword || ''), user.password);
    if (!isMatch) {
      throw new AppError(400, 'WRONG_PASSWORD', 'รหัสผ่านปัจจุบันไม่ถูกต้อง');
    }

    const hashedPassword = await bcrypt.hash(String(newPassword), 12);

    // ยกระดับความปลอดภัย: เมื่อเปลี่ยนรหัสผ่าน ให้ยกเลิก session เก่าทั้งหมดในระบบทันที
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });
    await prisma.refreshSession.deleteMany({ where: { userId } });

    return { message: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว' };
  }
}

export default new AuthService();
