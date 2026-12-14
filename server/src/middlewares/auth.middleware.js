import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';

export const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
export const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

export const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || '15m';
export const REFRESH_TOKEN_TTL = process.env.REFRESH_TOKEN_TTL || '7d';

// sid = เซสชัน (refresh) ที่ออก token นี้ ถ้าเซสชันถูกลบ (logout/เปลี่ยนรหัส/แบน) access token หยุดใช้ได้ทันที
export const signAccessToken = (user, sid) => {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      typ: 'access',
      sid,
      jti: crypto.randomUUID(),
    },
    ACCESS_SECRET,
    { expiresIn: ACCESS_TOKEN_TTL }
  );
};

export const signRefreshToken = (user, sessionId) => {
  return jwt.sign(
    {
      id: user.id,
      sid: sessionId,
      typ: 'refresh',
      jti: crypto.randomUUID(),
    },
    REFRESH_SECRET,
    { expiresIn: REFRESH_TOKEN_TTL }
  );
};

// รับ token จาก Authorization: Bearer เท่านั้น ไม่รับจาก cookie เพื่อไม่ให้ cookie ที่ถูกฝังจากโดเมนอื่น (เช่นโดเมนของด่าน) มาแทนตัวตนได้
export const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1] || null;
  }
  return null;
};

// เซสชันที่ออก access token นี้ต้องยังอยู่ และเป็นของผู้ใช้เดียวกัน
const sessionAlive = async (payload) => {
  if (!payload.sid) return false;
  const s = await prisma.refreshSession.findUnique({
    where: { id: payload.sid },
    select: { userId: true, expiresAt: true },
  });
  return Boolean(s && s.userId === payload.id && s.expiresAt > new Date());
};

export const authenticate = async (req, res, next) => {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
    });
  }

  try {
    const payload = jwt.verify(token, ACCESS_SECRET);

    // ป้องกันการนำ Refresh Token มาใช้แทน Access Token
    if (payload.typ && payload.typ !== 'access') {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN_TYPE',
        message: 'Token ไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
      });
    }

    if (!(await sessionAlive(payload))) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_REVOKED',
        message: 'เซสชันหมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่',
      });
    }

    // ตรวจสอบสถานะ User จากฐานข้อมูลล่าสุด
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        points: true,
        isBanned: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'ไม่พบบัญชีผู้ใช้งานในระบบ',
      });
    }

    if (user.isBanned) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_BANNED',
        message: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      success: false,
      code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      message: isExpired
        ? 'เซสชันหมดอายุ กรุณาต่ออายุเซสชันหรือเข้าสู่ระบบใหม่'
        : 'Token ไม่ถูกต้องหรือไม่สามารถยืนยันตัวตนได้',
    });
  }
};

/**
 * Optional Authentication: ถ้ามี Token ที่ถูกต้องจะแนบ user ให้ใน req.user
 * ถ้าไม่มีหรือไม่ถูกต้อง จะข้ามไปทำงานต่อโดยไม่บล็อกคำขอ (สำหรับ Public Endpoints)
 */
export const optionalAuthenticate = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();

  try {
    const payload = jwt.verify(token, ACCESS_SECRET);
    if (payload.typ === 'access' && payload.id && (await sessionAlive(payload))) {
      const user = await prisma.user.findUnique({
        where: { id: payload.id },
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
          points: true,
          isBanned: true,
          createdAt: true,
        },
      });
      if (user && !user.isBanned) {
        req.user = user;
      }
    }
  } catch {
    // ปล่อยผ่านเป็น guest
  }
  next();
};
