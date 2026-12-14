import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { loginLimiter } from '../src/middlewares/rateLimiter.middleware.js';

const startApp = async () => {
  const app = express();
  app.use(express.json());
  app.post('/login', loginLimiter, (req, res) => {
    res.status(req.body.password === 'ok' ? 200 : 401).json({});
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const url = `http://127.0.0.1:${server.address().port}/login`;
  const login = async (identifier, password) =>
    (
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      })
    ).status;
  return { login, close: () => server.close() };
};

test('ล็อกอินพลาดเกินกำหนดโดนบล็อก แต่คนละบัญชีบน IP เดียวกันไม่โดนด้วย', async () => {
  const { login, close } = await startApp();
  try {
    for (let i = 0; i < 8; i++) assert.equal(await login('alice', 'wrong'), 401);
    assert.equal(await login('alice', 'wrong'), 429);

    // บัญชีอื่นบน IP เดียวกันยังล็อกอินได้
    assert.equal(await login('bob', 'ok'), 200);
    assert.equal(await login('bob', 'wrong'), 401);
  } finally {
    close();
  }
});

test('ล็อกอินสำเร็จไม่นับเข้าโควตา', async () => {
  const { login, close } = await startApp();
  try {
    for (let i = 0; i < 20; i++) assert.equal(await login('carol', 'ok'), 200);
    for (let i = 0; i < 8; i++) assert.equal(await login('carol', 'wrong'), 401);
    assert.equal(await login('carol', 'wrong'), 429);
  } finally {
    close();
  }
});

test('ชื่อผู้ใช้ตัวพิมพ์เล็ก/ใหญ่ถือเป็นบัญชีเดียวกัน', async () => {
  const { login, close } = await startApp();
  try {
    for (let i = 0; i < 4; i++) await login('Dave', 'wrong');
    for (let i = 0; i < 4; i++) await login('dave', 'wrong');
    assert.equal(await login('DAVE', 'wrong'), 429);
  } finally {
    close();
  }
});

test('ส่ง flag: นับต่อผู้ใช้ ไม่ใช่ต่อ IP (คนละบัญชีบน IP เดียวกันไม่บล็อกกัน)', async () => {
  const { submitFlagLimiter } = await import('../src/middlewares/rateLimiter.middleware.js');
  const app = express();
  app.use((req, res, next) => { req.user = { id: Number(req.get('x-user')) }; next(); });
  app.post('/submit', submitFlagLimiter, (req, res) => res.json({}));
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const hit = async (user) =>
    (await fetch(`http://127.0.0.1:${server.address().port}/submit`, { method: 'POST', headers: { 'x-user': String(user) } })).status;
  try {
    for (let i = 0; i < 10; i++) assert.equal(await hit(1), 200);
    assert.equal(await hit(1), 429);
    assert.equal(await hit(2), 200);
  } finally {
    server.close();
  }
});
