import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middlewares/validate.middleware.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { apiLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { instancesService } from './instances.service.js';

const router = Router();
router.use(authenticate, apiLimiter);

router.post('/start/:labId', validate({ params: z.object({ labId: z.coerce.number().int().positive('Lab id ไม่ถูกต้อง').max(2147483647, 'ค่าไม่ถูกต้อง') }) }), async (req, res) => {
  const data = await instancesService.start(req.user, req.params.labId);
  res.status(201).json({ success: true, message: 'เริ่มด่านแล้ว', data });
});
router.get('/me', async (req, res) => {
  res.json({ success: true, data: await instancesService.getMine(req.user) });
});
router.delete('/me', async (req, res) => {
  const data = await instancesService.stop(req.user);
  res.json({ success: true, message: 'หยุดด่านแล้ว', data });
});
router.post('/me/extend', async (req, res) => {
  res.json({ success: true, message: 'ต่อเวลาแล้ว', data: await instancesService.extend(req.user) });
});

export default router;
