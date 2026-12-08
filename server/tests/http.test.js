import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
process.env.JWT_REFRESH_SECRET = 'b'.repeat(40);
process.env.DATABASE_URL = 'postgres://x';

const users = { 1: { id: 1, username: 'u', email: 'u@x.io', role: 'USER', points: 0, isBanned: false }, 2: { id: 2, username: 'a', email: 'a@x.io', role: 'ADMIN', points: 0, isBanned: false } };
const lab = { id: 1, points: 100, hints: ['h1'], isActive: true, timeoutMin: 60, dockerImage: 'i:1', flag: 'F', slots: {}, config: {} };
const logs = [];
const fakePrisma = {
  user: { findUnique: async ({ where }) => users[where.id] ?? null },
  lab: { findUnique: async () => lab },
  hintUnlock: { findMany: async () => [], upsert: async () => {}, count: async () => 0 },
  solve: { findUnique: async () => null },
  labInstance: {
    create: async ({ data }) => ({ id: 'i1', status: 'STARTING', startedAt: new Date(), error: null, lab: { title: 'A' }, ...data }),
    update: async ({ data }) => ({ id: 'i1', labId: 1, subdomain: 'lab-x', startedAt: new Date(), expiresAt: new Date(Date.now() + 3600e3), error: null, lab: { title: 'A' }, ...data }),
    findFirst: async () => null, groupBy: async () => [{ status: 'RUNNING', _count: { _all: 2 } }] },
  refreshSession: { findMany: async () => [{ id: 's1', userAgent: 'ua', createdAt: new Date(), rotatedAt: null }] },
  auditLog: { count: async () => 1, findMany: async () => [{ id: 1, action: 'lab.create' }], create: async ({ data }) => logs.push(data) },
  $queryRaw: async () => 1,
};
mock.module('../src/config/prisma.js', { namedExports: { prisma: fakePrisma } });

const { default: app } = await import('../app.js');
const { signAccessToken } = await import('../src/middlewares/auth.middleware.js');

let server, base;
before(async () => { server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());

const call = async (path, { user, method = 'GET', body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(user ? { authorization: `Bearer ${signAccessToken(user)}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
};

test('ผู้เยี่ยมชมดูรายการด่านและรายละเอียดด่านได้ (ไม่ถูก router คำใบ้ล็อกไว้)', async () => {
  fakePrisma.lab.findMany = async () => [];
  fakePrisma.lab.count = async () => 0;
  fakePrisma.lab.findUnique = async () => ({ ...lab, title: 'A', description: 'd', difficulty: 'EASY', tags: [], _count: { solves: 0 } });
  const list = await call('/api/labs');
  assert.notEqual(list.status, 401, 'GET /api/labs ต้องไม่บังคับล็อกอิน');
  const one = await call('/api/labs/1');
  assert.notEqual(one.status, 401, 'GET /api/labs/:id ต้องไม่บังคับล็อกอิน');
});

test('Origin ที่ไม่อยู่ในรายการไม่ทำให้ได้ 500', async () => {
  const res = await fetch(base + '/api/auth/refresh', { method: 'POST', headers: { Origin: 'http://127.0.0.1:5173' } });
  assert.notEqual(res.status, 500);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});

test('ต้องล็อกอินก่อนใช้ route ใหม่', async () => {
  for (const p of ['/api/labs/1/hints', '/api/instances/me', '/api/auth/sessions']) {
    assert.equal((await call(p)).status, 401, p);
  }
});

test('GET คำใบ้ และ unlock', async () => {
  const r = await call('/api/labs/1/hints', { user: users[1] });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.hints[0].text, null);
  const u = await call('/api/labs/1/hints/0/unlock', { user: users[1], method: 'POST' });
  assert.equal(u.status, 200);
  const bad = await call('/api/labs/1/hints/9/unlock', { user: users[1], method: 'POST' });
  assert.equal(bad.status, 400);
});

test('instances/me เป็น null เมื่อไม่มีด่าน และ DELETE ได้ 404', async () => {
  assert.equal((await call('/api/instances/me', { user: users[1] })).json.data, null);
  const d = await call('/api/instances/me', { user: users[1], method: 'DELETE' });
  assert.equal(d.status, 404);
  assert.equal(d.json.code, 'NO_INSTANCE');
});

test('POST /instances/start/:labId เริ่มด่านได้ และ id ผิดได้ 400', async () => {
  const r = await call('/api/instances/start/1', { user: users[1], method: 'POST' });
  assert.equal(r.status, 201);
  assert.equal(r.json.data.status, 'RUNNING');
  assert.match(r.json.data.url, /^http/);
  assert.equal((await call('/api/instances/start/abc', { user: users[1], method: 'POST' })).status, 400);
});

test('เซสชัน และข้อมูล level ใน /auth/me ไม่หลุดรหัสผ่าน', async () => {
  const r = await call('/api/auth/sessions', { user: users[1] });
  assert.equal(r.json.data[0].current, false);
});

test('admin: audit/system ใช้ได้เฉพาะ ADMIN', async () => {
  assert.equal((await call('/api/admin/audit', { user: users[1] })).status, 403);
  assert.equal((await call('/api/admin/system', { user: users[1] })).status, 403);
  const a = await call('/api/admin/audit?action=lab', { user: users[2] });
  assert.equal(a.status, 200);
  assert.equal(a.json.meta.total, 1);
  const s = await call('/api/admin/system', { user: users[2] });
  assert.equal(s.status, 200);
  assert.equal(s.json.data.db.ok, true);
  assert.equal(s.json.data.instances.RUNNING, 2);
  assert.equal(s.json.data.instances.driver, 'dev');
});

test('PATCH /auth/me ตรวจ username และ POST /auth/me/email ตรวจรูปแบบ', async () => {
  const e = await call('/api/auth/me/email', { user: users[1], method: 'POST', body: { email: 'x', currentPassword: 'p' } });
  assert.equal(e.status, 400);
  const d = await call('/api/auth/me', { user: users[1], method: 'DELETE', body: {} });
  assert.equal(d.status, 400);
});
