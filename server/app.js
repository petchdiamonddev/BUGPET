import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { ZodError } from 'zod';

import { swaggerDocument } from './src/config/swagger.js';
import authRoutes from './src/modules/auth/auth.routes.js';
import labsRoutes from './src/modules/labs/labs.routes.js';
import solvesRoutes from './src/modules/solves/solves.routes.js';
import leaderboardRoutes from './src/modules/leaderboard/leaderboard.routes.js';
import instancesRoutes from './src/modules/instances/instances.routes.js';
import hintsRoutes from './src/modules/hints/hints.routes.js';
import avatarRoutes from './src/modules/avatars/avatar.routes.js';
import adminRoutes from './src/modules/admin/admin.routes.js';
import { AppError } from './src/utils/errors.js';
import { logger } from './src/config/logger.js';
import { assertEnv } from './src/config/env.js';
import { prisma } from './src/config/prisma.js';

assertEnv();

const app = express();

app.disable('x-powered-by');

// ถ้าวางหลัง Nginx/Load balancer ให้ตั้ง TRUST_PROXY=จำนวนชั้น proxy (เช่น 1)
// ไม่งั้น req.ip จะเป็น IP ของ proxy และ rate limit จะนับรวมทุกคนเป็นคนเดียว
const trustProxyHops = Number(process.env.TRUST_PROXY);
if (Number.isInteger(trustProxyHops) && trustProxyHops > 0) {
  app.set('trust proxy', trustProxyHops);
}

// Security headers (หน้า Swagger ต้องใช้ inline script จึงปิดเฉพาะ CSP ของ /api-docs)
const secureHeaders = helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } });
const docsHeaders = helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});
app.use((req, res, next) =>
  req.path.startsWith('/api-docs') ? docsHeaders(req, res, next) : secureHeaders(req, res, next)
);

// Allowed Origins สำหรับ CORS
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map((o) => o.trim())
  : ['http://localhost:5173', 'http://localhost:3000'];

app.use(
  cors({
    origin: (origin, callback) => {
      // origin ที่ไม่อยู่ในรายการแค่ไม่ได้รับ header CORS (เบราว์เซอร์จะบล็อกเอง)
      // ไม่โยน error เพราะคำขอแบบ same-origin ผ่าน proxy (เช่น nginx, vite) ก็ส่ง Origin มาด้วย
      return callback(null, !origin || allowedOrigins.includes(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: true, limit: '64kb' }));
app.use(cookieParser());

// Swagger UI สำหรับ Dev & API Documentation (production ปิดไว้ เว้นแต่ตั้ง ENABLE_DOCS=true)
const docsEnabled = process.env.NODE_ENV !== 'production' || process.env.ENABLE_DOCS === 'true';
if (docsEnabled) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
}

// Health check
app.get('/', (req, res) => {
  res.json({
    name: 'BUGPET API',
    version: '1.0.0',
    status: 'ok',
    ...(docsEnabled ? { docs: '/api-docs' } : {}),
  });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', uptimeSec: Math.round(process.uptime()) });
});

// พร้อมรับงานจริงไหม: เช็กว่าต่อฐานข้อมูลได้ (ใช้กับ monitor และ healthcheck ของ compose)
app.get('/api/ready', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'db_unavailable' });
  }
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', avatarRoutes);
app.use('/api/labs', hintsRoutes);
app.use('/api/labs', labsRoutes);
app.use('/api/instances', instancesRoutes);
app.use('/api/solves', solvesRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/admin', adminRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'ไม่พบเส้นทาง API (404 Not Found)' });
});

// Global Error Handler
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: err.issues[0]?.message || 'ข้อมูลไม่ถูกต้อง',
      errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      code: err.code,
      message: err.message,
      ...err.extra,
    });
  }

  const statusCode = err.status || err.statusCode || 500;
  if (statusCode < 500) {
    return res.status(statusCode).json({
      success: false,
      code: err.code || 'REQUEST_ERROR',
      message: err.message,
      ...(err.extra ?? {}),
    });
  }

  logger.error({ msg: 'Unhandled error', error: err.message, stack: err.stack, url: req.originalUrl });
  res.status(500).json({
    success: false,
    code: 'INTERNAL_ERROR',
    message: process.env.NODE_ENV === 'production' ? 'เกิดข้อผิดพลาดภายในระบบ' : err.message,
  });
});

export default app;
