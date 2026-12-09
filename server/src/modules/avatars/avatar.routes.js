import { Router } from 'express';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { avatarService } from './avatar.service.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { AppError } from '../../utils/errors.js';
import { ALLOWED_AVATAR_TYPES, MAX_AVATAR_BYTES } from './avatar.rules.js';

const router = Router();

const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'อัปโหลดรูปบ่อยเกินไป กรุณารอสักครู่' },
});

// อัปโหลดรูปของตัวเอง: ส่งไฟล์ตรงๆ เป็น body (Content-Type เป็น image/png, image/jpeg หรือ image/webp)
router.put(
  '/me/avatar',
  authenticate,
  uploadLimiter,
  express.raw({ type: ALLOWED_AVATAR_TYPES, limit: MAX_AVATAR_BYTES }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      throw new AppError(415, 'UNSUPPORTED_TYPE', 'รองรับเฉพาะไฟล์ PNG, JPEG และ WebP');
    }
    const avatar = await avatarService.upload(req.user.id, req.body);
    res.status(200).json({ success: true, message: 'อัปโหลดรูปประจำตัวแล้ว', data: { avatar } });
  }
);

router.delete('/me/avatar', authenticate, uploadLimiter, async (req, res) => {
  const avatar = await avatarService.remove(req.user.id);
  res.status(200).json({ success: true, message: 'ลบรูปที่อัปโหลดแล้ว', data: { avatar } });
});

// ดูรูปของผู้ใช้ (สาธารณะ เหมือนหน้าโปรไฟล์) URL มี ?v=<รหัสรูป> จึงแคชได้ยาว
router.get('/:id/avatar', async (req, res) => {
  const id = Number(req.params.id);
  const img = Number.isInteger(id) && id > 0 && id <= 2147483647 ? await avatarService.get(id) : null;
  if (!img) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'ไม่พบรูป' });
  res.set({
    'Content-Type': 'image/webp',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  res.send(Buffer.from(img.data));
});

export default router;
