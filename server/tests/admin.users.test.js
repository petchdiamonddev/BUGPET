import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// จำลอง prisma เพื่อทดสอบกฎของ admin โดยไม่ต้องมี DB (ต้องรันด้วย --experimental-test-module-mocks)
const calls = [];
const db = { users: new Map(), solves: [] };

const fakePrisma = {
  user: {
    findUnique: async ({ where }) => db.users.get(where.id) ?? null,
    delete: async ({ where }) => { calls.push(['user.delete', where.id]); db.users.delete(where.id); },
    update: async ({ where, data }) => { calls.push(['user.update', where.id, Object.keys(data)]); },
    updateMany: async ({ where, data }) => { calls.push(['user.updateMany', where.id, data.points]); },
  },
  refreshSession: {
    deleteMany: async ({ where }) => { calls.push(['session.deleteMany', where.userId]); return { count: 1 }; },
  },
  solve: {
    deleteMany: async ({ where }) => {
      const before = db.solves.length;
      db.solves = db.solves.filter((s) => !(s.userId === where.userId && (!where.labId || s.labId === where.labId)));
      return { count: before - db.solves.length };
    },
    findMany: async ({ where }) => db.solves.filter((s) => s.userId === where.userId).map((s) => ({ lab: { points: s.points } })),
  },
  userBadge: { findMany: async () => [{ badge: { points: 50 } }] },
  labInstance: { findMany: async () => [] },
};

mock.module('../src/config/prisma.js', { namedExports: { prisma: fakePrisma } });
const { default: adminController } = await import('../src/modules/admin/admin.controller.js');

const makeRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
};
const run = async (method, { id, labId, body = {}, adminId = 1 }) => {
  const req = { params: { id: String(id), ...(labId ? { labId: String(labId) } : {}) }, body, user: { id: adminId } };
  const res = makeRes();
  try { await adminController[method](req, res); return { res }; } catch (error) { return { error }; }
};

beforeEach(() => {
  calls.length = 0;
  db.users = new Map([
    [1, { id: 1, username: 'admin', role: 'ADMIN' }],
    [2, { id: 2, username: 'user', role: 'USER' }],
    [3, { id: 3, username: 'admin2', role: 'ADMIN' }],
  ]);
  db.solves = [{ userId: 2, labId: 10, points: 100 }, { userId: 2, labId: 11, points: 200 }];
});

test('ลบตัวเองไม่ได้', async () => {
  const { error } = await run('deleteUser', { id: 1 });
  assert.equal(error.code, 'SELF_MODIFICATION');
  assert.equal(db.users.has(1), true);
});

test('ลบ ADMIN คนอื่นไม่ได้', async () => {
  const { error } = await run('deleteUser', { id: 3 });
  assert.equal(error.code, 'ADMIN_PROTECTED');
});

test('ลบ USER ได้ / ลบคนที่ไม่มีได้ 404', async () => {
  const ok = await run('deleteUser', { id: 2 });
  assert.equal(ok.res.statusCode, 200);
  assert.equal(db.users.has(2), false);
  const missing = await run('deleteUser', { id: 99 });
  assert.equal(missing.error.status, 404);
});

test('รีเซ็ตรหัสผ่าน: รหัสอ่อนไม่ผ่าน, ADMIN/ตัวเองไม่ได้', async () => {
  assert.equal((await run('resetUserPassword', { id: 2, body: { newPassword: 'abc' } })).error.code, 'VALIDATION_ERROR');
  assert.equal((await run('resetUserPassword', { id: 3, body: { newPassword: 'Newpass123' } })).error.code, 'ADMIN_PROTECTED');
  assert.equal((await run('resetUserPassword', { id: 1, body: { newPassword: 'Newpass123' } })).error.code, 'SELF_MODIFICATION');
  assert.equal(calls.length, 0);
});

test('รีเซ็ตรหัสผ่านสำเร็จ: เปลี่ยนรหัสและล้างทุกเซสชัน', async () => {
  const { res } = await run('resetUserPassword', { id: 2, body: { newPassword: 'Newpass123' } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.map((c) => c[0]), ['user.update', 'session.deleteMany']);
  assert.deepEqual(calls[0][2], ['password']);
});

test('ล้างผลทั้งหมด: คะแนน = โบนัส badge อย่างเดียว (50)', async () => {
  const { res } = await run('clearUserSolves', { id: 2 });
  assert.equal(res.body.data.deleted, 2);
  assert.deepEqual(calls.at(-1), ['user.updateMany', 2, 50]);
});

test('ล้างผลด่านเดียว: เหลือคะแนนอีกด่าน + badge (200 + 50)', async () => {
  const { res } = await run('clearUserSolves', { id: 2, labId: 10 });
  assert.equal(res.body.data.deleted, 1);
  assert.deepEqual(calls.at(-1), ['user.updateMany', 2, 250]);
});

test('ล้างด่านที่ยังไม่เคยแก้ -> 404', async () => {
  const { error } = await run('clearUserSolves', { id: 2, labId: 99 });
  assert.equal(error.status, 404);
});
