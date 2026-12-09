import { Router } from 'express';
import { z } from 'zod';
import adminController from './admin.controller.js';
import labsController from '../labs/labs.controller.js';
import { prisma } from '../../config/prisma.js';
import { getSystemStatus } from './system.service.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { optionalEnum, optionalInt, optionalText } from '../../utils/query.js';
import {
  createLabSchema,
  updateLabSchema,
  labIdParamSchema,
  adminListLabsQuerySchema,
} from '../labs/labs.validation.js';

const router = Router();

// ล็อคความปลอดภัยทั้ง router ให้เฉพาะ Role ADMIN เท่านั้น
router.use(authenticate, authorize(['ADMIN']));

// Overview & Statistics
router.get('/stats', (req, res) => adminController.getDashboardStats(req, res));

// System & Audit
router.get('/system', async (req, res) => {
  res.json({ success: true, data: await getSystemStatus() });
});
router.get(
  '/audit',
  validate({
    query: z.object({
      action: optionalText(60, 'การกระทำ'),
      page: optionalInt(1, 100000, 1, 'หน้า'),
      limit: optionalInt(1, 100, 30, 'จำนวนต่อหน้า'),
    }),
  }),
  async (req, res) => {
    const { action, page = 1, limit = 30 } = req.validQuery;
    const where = action ? { action: { startsWith: action } } : {};
    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    ]);
    res.json({ success: true, data: items, meta: { total, page, pages: Math.max(1, Math.ceil(total / limit)) } });
  }
);

// Security
router.get('/security', (req, res) => adminController.getSecurityOverview(req, res));
router.get(
  '/login-events',
  validate({
    query: z.object({
      success: optionalEnum(['true', 'false'], 'สถานะ'),
      ip: optionalText(64, 'IP'),
      page: optionalInt(1, 100000, 1, 'หน้า'),
      limit: optionalInt(1, 100, 30, 'จำนวนต่อหน้า'),
    }),
  }),
  (req, res) => adminController.listLoginEvents(req, res)
);

// User Management
const userQuerySchema = {
  query: z.object({
    search: optionalText(120, 'คำค้น'),
    role: optionalEnum(['ADMIN', 'USER'], 'สิทธิ์ผู้ใช้'),
    banned: optionalEnum(['true', 'false'], 'สถานะแบน'),
    page: optionalInt(1, 100000, 1, 'หน้า'),
    limit: optionalInt(1, 100, 50, 'จำนวนต่อหน้า'),
  }),
};

router.get('/users', validate(userQuerySchema), (req, res) =>
  adminController.getAllUsers(req, res)
);
router.patch(
  '/users/:id',
  validate({
    params: z.object({ id: z.coerce.number().int().positive('ผู้ใช้ไม่ถูกต้อง').max(2147483647, 'ค่าไม่ถูกต้อง') }),
    body: z.object({
      role: z.enum(['ADMIN', 'USER']).optional(),
      isBanned: z.boolean().optional(),
    }),
  }),
  (req, res) => adminController.updateUser(req, res)
);

const userIdParam = z.coerce.number().int().positive('ผู้ใช้ไม่ถูกต้อง').max(2147483647, 'ค่าไม่ถูกต้อง');
const labIdParam = z.coerce.number().int().positive('Lab id ไม่ถูกต้อง').max(2147483647, 'ค่าไม่ถูกต้อง');

router.get('/users/:id', validate({ params: z.object({ id: userIdParam }) }), (req, res) =>
  adminController.getUser(req, res)
);
router.delete('/users/:id', validate({ params: z.object({ id: userIdParam }) }), (req, res) =>
  adminController.deleteUser(req, res)
);
router.post(
  '/users/:id/reset-password',
  validate({
    params: z.object({ id: userIdParam }),
    body: z.object({ newPassword: z.string().min(8, 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร') }),
  }),
  (req, res) => adminController.resetUserPassword(req, res)
);
router.delete('/users/:id/solves', validate({ params: z.object({ id: userIdParam }) }), (req, res) =>
  adminController.clearUserSolves(req, res)
);
router.delete(
  '/users/:id/solves/:labId',
  validate({ params: z.object({ id: userIdParam, labId: labIdParam }) }),
  (req, res) => adminController.clearUserSolves(req, res)
);

// Lab Management (รวมแล็บ Inactive และเปิดเผย Flag สำหรับ Admin)
router.get('/labs', validate(adminListLabsQuerySchema), (req, res) =>
  adminController.listLabs(req, res)
);
router.get('/labs/:id', validate(labIdParamSchema), (req, res) =>
  adminController.getLab(req, res)
);
router.get('/labs/:id/solvers', validate(labIdParamSchema), (req, res) =>
  adminController.getLabSolvers(req, res)
);
router.post('/labs', validate(createLabSchema), (req, res) =>
  labsController.createLab(req, res)
);
router.put('/labs/:id', validate(updateLabSchema), (req, res) =>
  labsController.updateLab(req, res)
);
router.patch('/labs/:id/toggle', validate(labIdParamSchema), (req, res) =>
  labsController.toggleLabActive(req, res)
);
router.post('/labs/:id/reset', validate(labIdParamSchema), (req, res) =>
  adminController.resetLab(req, res)
);
router.delete('/labs/:id', validate(labIdParamSchema), (req, res) =>
  labsController.deleteLab(req, res)
);

export default router;
