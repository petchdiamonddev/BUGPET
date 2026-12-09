import { Router } from 'express';
import { z } from 'zod';
import authController from './auth.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  loginLimiter,
  loginIpLimiter,
  registerLimiter,
  refreshLimiter,
} from '../../middlewares/rateLimiter.middleware.js';

const router = Router();

const updateProfileSchema = {
  body: z.object({
    bio: z.string().max(280, 'คำอธิบาย Bio ต้องไม่เกิน 280 ตัวอักษร').nullable().optional(),
    username: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ใช้').max(24, 'ชื่อผู้ใช้ต้องไม่เกิน 24 ตัวอักษร').optional(),
    displayName: z.string().max(80).nullable().optional(),
    location: z.string().max(120).nullable().optional(),
    website: z.string().max(300).nullable().optional(),
    avatar: z.string().max(30).nullable().optional(),
  }),
};

const changeEmailSchema = {
  body: z.object({
    email: z.string().trim().min(1, 'กรุณากรอกอีเมล').max(254, 'อีเมลยาวเกินไป'),
    currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน'),
  }),
};

const deleteAccountSchema = {
  body: z.object({ password: z.string().min(1, 'กรุณากรอกรหัสผ่านเพื่อยืนยัน') }),
};

const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน'),
    newPassword: z.string().min(8, 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร'),
  }),
};

// Public Routes พร้อม Rate Limiter
router.post('/register', registerLimiter, (req, res) => authController.register(req, res));
router.post('/login', loginIpLimiter, loginLimiter, (req, res) => authController.login(req, res));
router.post('/refresh', refreshLimiter, (req, res) => authController.refreshToken(req, res));
router.post('/logout', (req, res) => authController.logout(req, res));

// Protected Routes (ต้องยืนยันตัวตน)
router.post('/logout-all', authenticate, (req, res) => authController.logoutAll(req, res));
router.get('/me', authenticate, (req, res) => authController.me(req, res));
router.patch('/me', authenticate, validate(updateProfileSchema), (req, res) =>
  authController.updateProfile(req, res)
);
router.post('/me/email', authenticate, validate(changeEmailSchema), (req, res) =>
  authController.changeEmail(req, res)
);
router.delete('/me', authenticate, validate(deleteAccountSchema), (req, res) =>
  authController.deleteAccount(req, res)
);
router.get('/me/logins', authenticate, (req, res) => authController.listLogins(req, res));
router.get('/me/export', authenticate, (req, res) => authController.exportData(req, res));
router.get('/sessions', authenticate, (req, res) => authController.listSessions(req, res));
router.delete('/sessions/:id', authenticate, (req, res) => authController.revokeSession(req, res));
router.post('/me/password', authenticate, validate(changePasswordSchema), (req, res) =>
  authController.changePassword(req, res)
);

export default router;
