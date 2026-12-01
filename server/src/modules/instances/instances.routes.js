import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { apiLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { instancesService } from './instances.service.js';

const router = Router();
router.use(authenticate, apiLimiter);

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
