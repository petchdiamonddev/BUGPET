import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { apiLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { hintsService } from './hints.service.js';

const router = Router();
const labId = z.coerce.number().int().positive('Lab id ไม่ถูกต้อง').max(2147483647, 'ค่าไม่ถูกต้อง');

// ห้ามใช้ router.use ตรงนี้ เพราะ router นี้ถูกเมานต์ที่ /api/labs ร่วมกับรายการด่านที่ผู้เยี่ยมชมดูได้

router.get('/:id/hints', authenticate, apiLimiter, validate({ params: z.object({ id: labId }) }), async (req, res) => {
  res.json({ success: true, data: await hintsService.list(req.user.id, req.params.id) });
});

router.post(
  '/:id/hints/:index/unlock',
  authenticate,
  apiLimiter,
  validate({ params: z.object({ id: labId, index: z.coerce.number().int().min(0).max(4) }) }),
  async (req, res) => {
    const data = await hintsService.unlock(req.user.id, req.params.id, req.params.index);
    res.json({ success: true, message: 'เปิดคำใบ้แล้ว', data });
  }
);

export default router;
