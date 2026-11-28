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

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// รหัสผ่านอย่างน้อย 8 ตัวอักษร ต้องมีทั้งตัวอักษรและตัวเลข
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

const safeUser = (user) => {
  const { password, ...safe } = user;
  return safe;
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
  async register({ username, email, password }) {
    const cleanUsername = String(username || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanUsername || !cleanEmail || !password) {
      const err = new Error('กรุณากรอกข้อมูลให้ครบถ้วน');
      err.statusCode = 400;
      throw err;
    }

    if (!USERNAME_REGEX.test(cleanUsername)) {
      const err = new Error('ชื่อผู้ใช้ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือ _ . - และมีความยาว 3-24 ตัวอักษร');
      err.statusCode = 400;
      throw err;
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      const err = new Error('รูปแบบอีเมลไม่ถูกต้อง');
      err.statusCode = 400;
      throw err;
    }

    if (!PASSWORD_REGEX.test(String(password))) {
      const err = new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร และต้องประกอบด้วยทั้งตัวอักษรและตัวเลข');
      err.statusCode = 400;
      throw err;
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
      const err = new Error(
        existing.email === cleanEmail
          ? 'อีเมลนี้ถูกใช้งานไปแล้ว'
          : 'ชื่อผู้ใช้นี้ถูกใช้งานไปแล้ว'
      );
      err.statusCode = 409;
      throw err;
    }

    // เข้ารหัสผ่านด้วย bcrypt (Cost factor = 12)
    const hashedPassword = await bcrypt.hash(String(password), 12);
    const newUser = await prisma.user.create({
      data: {
        username: cleanUsername,
        email: cleanEmail,
        password: hashedPassword,
      },
    });

    return safeUser(newUser);
  }

  async login({ identifier, password, userAgent }) {
    const cleanIdentifier = String(identifier || '').trim();
    if (!cleanIdentifier || !password) {
      const err = new Error('กรุณากรอกชื่อผู้ใช้/อีเมล และรหัสผ่าน');
      err.statusCode = 400;
      throw err;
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
      const err = new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      err.statusCode = 401;
      throw err;
    }

    if (user.isBanned) {
      const err = new Error('บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
      err.statusCode = 403;
      throw err;
    }

    const isMatch = await bcrypt.compare(String(password), user.password);
    if (!isMatch) {
      const err = new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      err.statusCode = 401;
      throw err;
    }

    // บันทึกเวลาเข้าใช้งานล่าสุด
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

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
      const err = new Error('ไม่พบ Refresh Token ในระบบ');
      err.statusCode = 401;
      throw err;
    }

    let payload;
    try {
      payload = jwt.verify(refreshToken, REFRESH_SECRET);
    } catch (jwtErr) {
      const isExpired = jwtErr.name === 'TokenExpiredError';
      const err = new Error(
        isExpired
          ? 'Refresh Token หมดอายุ กรุณาเข้าสู่ระบบใหม่'
          : 'Refresh Token ไม่ถูกต้อง'
      );
      err.statusCode = 401;
      throw err;
    }

    if (payload.typ !== 'refresh' || !payload.sid) {
      const err = new Error('ประเภท Token ไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่');
      err.statusCode = 401;
      throw err;
    }

    const session = await prisma.refreshSession.findUnique({ where: { id: payload.sid } });
    const user = await prisma.user.findUnique({ where: { id: payload.id } });

    if (!user || (session && session.userId !== user.id)) {
      const err = new Error('ไม่พบข้อมูลผู้ใช้ในระบบ');
      err.statusCode = 401;
      throw err;
    }

    if (user.isBanned) {
      const err = new Error('บัญชีนี้ถูกระงับการใช้งาน');
      err.statusCode = 403;
      throw err;
    }

    const incomingHash = hashToken(refreshToken);
    const decision = evaluateRefresh(session, incomingHash);

    if (decision === 'MISSING' || decision === 'EXPIRED') {
      if (session) await prisma.refreshSession.deleteMany({ where: { id: session.id } });
      const err = new Error('เซสชันหมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่');
      err.statusCode = 401;
      throw err;
    }

    if (decision === 'REUSE') {
      await prisma.refreshSession.deleteMany({ where: { id: session.id } });
      const err = new Error('ตรวจพบความผิดปกติของเซสชัน กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      err.statusCode = 401;
      throw err;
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
      const err = new Error('ไม่พบข้อมูลผู้ใช้');
      err.statusCode = 404;
      throw err;
    }
    return safeUser(user);
  }

  async updateProfile(userId, { bio }) {
    const cleanBio = bio !== undefined ? (bio ? String(bio).slice(0, 280) : null) : undefined;
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(cleanBio !== undefined ? { bio: cleanBio } : {}),
      },
    });
    return safeUser(user);
  }

  async changePassword(userId, { currentPassword, newPassword }) {
    if (!newPassword || !PASSWORD_REGEX.test(String(newPassword))) {
      const err = new Error(
        'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร และต้องประกอบด้วยทั้งตัวอักษรและตัวเลข'
      );
      err.statusCode = 400;
      throw err;
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      const err = new Error('ไม่พบข้อมูลผู้ใช้');
      err.statusCode = 404;
      throw err;
    }

    const isMatch = await bcrypt.compare(String(currentPassword || ''), user.password);
    if (!isMatch) {
      const err = new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
      err.statusCode = 400;
      throw err;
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
