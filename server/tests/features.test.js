import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const db = { labs: new Map(), instances: [], unlocks: [], solves: [], users: new Map(), sessions: [] };
let seq = 0;
const started = [];
const stopped = [];

const matchInst = (i, w) =>
  (w.userId === undefined || i.userId === w.userId) &&
  (!w.status?.in || w.status.in.includes(i.status)) &&
  (w.id === undefined || i.id === w.id);

const fakePrisma = {
  $executeRaw: async () => 0,
  $transaction: async (fn) => (typeof fn === 'function' ? fn(fakePrisma) : Promise.all(fn)),
  lab: { findUnique: async ({ where }) => db.labs.get(where.id) ?? null },
  labInstance: {
    count: async () => 0,
    findMany: async ({ where }) => db.instances.filter((x) => (!where.userId || x.userId === where.userId) && (!where.labId || x.labId === where.labId) && where.status.in.includes(x.status)),
    findFirst: async ({ where }) => {
      const i = db.instances.filter((x) => matchInst(x, where)).at(-1);
      return i ? { ...i, lab: db.labs.get(i.labId) } : null;
    },
    create: async ({ data }) => {
      const row = { id: `i${++seq}`, status: 'STARTING', startedAt: new Date(), containerId: null, error: null, ...data };
      db.instances.push(row);
      return { ...row, lab: db.labs.get(row.labId) };
    },
    update: async ({ where, data }) => {
      const row = db.instances.find((x) => x.id === where.id);
      Object.assign(row, data);
      return { ...row, lab: db.labs.get(row.labId) };
    },
  },
  hintUnlock: {
    findMany: async ({ where }) => db.unlocks.filter((u) => u.userId === where.userId && u.labId === where.labId),
    upsert: async ({ create }) => {
      if (!db.unlocks.some((u) => u.userId === create.userId && u.labId === create.labId && u.hintIndex === create.hintIndex)) db.unlocks.push(create);
    },
    count: async ({ where }) => db.unlocks.filter((u) => u.userId === where.userId && u.labId === where.labId).length,
  },
  solve: { findUnique: async ({ where }) => db.solves.find((s) => s.userId === where.userId_labId.userId && s.labId === where.userId_labId.labId) ?? null },
  user: {
    findUnique: async ({ where }) => db.users.get(where.id) ?? null,
    delete: async ({ where }) => { db.users.delete(where.id); },
  },
  refreshSession: {
    findMany: async ({ where }) => db.sessions.filter((s) => s.userId === where.userId),
    deleteMany: async ({ where }) => {
      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => !(s.id === where.id && s.userId === where.userId));
      return { count: before - db.sessions.length };
    },
  },
};

mock.module('../src/config/prisma.js', { namedExports: { prisma: fakePrisma } });
mock.module('../src/modules/instances/launcher.js', {
  namedExports: {
    getLauncher: () => ({
      name: 'fake',
      start: async (a) => { started.push(a); return { containerId: 'c1' }; },
      stop: async (i) => { stopped.push(i.id); },
      isAlive: async () => true,
    }),
    randomId: () => 'abc123',
  },
});

const { instancesService } = await import('../src/modules/instances/instances.service.js');
const { hintsService } = await import('../src/modules/hints/hints.service.js');
const { default: authService } = await import('../src/modules/auth/auth.service.js');

beforeEach(() => {
  seq = 0; started.length = 0; stopped.length = 0;
  db.labs = new Map([
    [1, { id: 1, title: 'A', points: 100, timeoutMin: 60, isActive: true, dockerImage: 'img:1', flag: 'PETBUG{x}', hints: ['h1', 'h2'], slots: { search: ['secure', 'sqli'] }, config: { search: 'sqli' } }],
    [2, { id: 2, title: 'B', points: 50, timeoutMin: 30, isActive: true, dockerImage: 'img:2', flag: 'PETBUG{y}', hints: [], slots: {}, config: {} }],
    [3, { id: 3, title: 'Off', points: 50, timeoutMin: 30, isActive: false, dockerImage: 'img:3', flag: 'PETBUG{z}', hints: [], slots: {}, config: {} }],
  ]);
  db.instances = []; db.unlocks = []; db.solves = []; db.sessions = [];
  db.users = new Map();
});

const U = { id: 7 };

test('เริ่มด่าน: ส่ง LAB_CONFIG ที่เลือกไว้เข้าคอนเทนเนอร์และคืนสถานะ RUNNING', async () => {
  const r = await instancesService.start(U, 1);
  assert.equal(r.status, 'RUNNING');
  assert.match(r.url, /lab-abc123/);
  assert.equal(started[0].env.LAB_CONFIG, 'search=sqli');
  assert.equal(started[0].env.LAB_FLAG, 'PETBUG{x}');
  assert.ok(r.remainingSec > 3500 && r.remainingSec <= 3600);
});

test('เริ่มด่านเดิมซ้ำได้อินสแตนซ์เดิม / ด่านอื่นต้องหยุดก่อน', async () => {
  const a = await instancesService.start(U, 1);
  const again = await instancesService.start(U, 1);
  assert.equal(again.id, a.id);
  assert.equal(started.length, 1);
  await assert.rejects(instancesService.start(U, 2), { code: 'OTHER_INSTANCE_RUNNING', status: 409 });
});

test('ด่านที่ปิดอยู่เริ่มไม่ได้', async () => {
  await assert.rejects(instancesService.start(U, 3), { status: 404 });
  await assert.rejects(instancesService.start(U, 99), { status: 404 });
});

test('หมดเวลาแล้วถือว่าไม่มีด่านรัน และปิดคอนเทนเนอร์ให้', async () => {
  const a = await instancesService.start(U, 1);
  db.instances[0].expiresAt = new Date(Date.now() - 1000);
  assert.equal(await instancesService.getMine(U), null);
  assert.deepEqual(stopped, [a.id]);
  assert.equal(db.instances[0].stopReason, 'EXPIRED');
  const next = await instancesService.start(U, 2);
  assert.equal(next.labId, 2);
});

test('หยุดด่าน / ไม่มีด่านรันตอนหยุดได้ 404', async () => {
  await assert.rejects(instancesService.stop(U), { code: 'NO_INSTANCE' });
  await instancesService.start(U, 1);
  await instancesService.stop(U);
  assert.equal(db.instances[0].status, 'STOPPED');
  assert.equal(db.instances[0].stopReason, 'USER');
});

test('คำใบ้: ยังไม่เปิดไม่เห็นข้อความ เปิดแล้วหักคะแนน', async () => {
  const before = await hintsService.list(7, 1);
  assert.equal(before.hints[0].text, null);
  assert.equal(before.pointsIfNextHint, 90);
  const after = await hintsService.unlock(7, 1, 0);
  assert.equal(after.hints[0].text, 'h1');
  assert.equal(after.hints[1].text, null);
  assert.equal(after.hintsUsed, 1);
  assert.equal(after.pointsNow, 90);
  const dup = await hintsService.unlock(7, 1, 0);
  assert.equal(dup.hintsUsed, 1);
});

test('คำใบ้: ข้อที่ไม่มี 404 / แก้ด่านแล้วเปิดไม่ได้', async () => {
  await assert.rejects(hintsService.unlock(7, 1, 4), { status: 404 });
  db.solves.push({ userId: 7, labId: 1 });
  await assert.rejects(hintsService.unlock(7, 1, 0), { code: 'ALREADY_SOLVED' });
});

test('เซสชัน: ถอนได้เฉพาะของตัวเอง', async () => {
  db.sessions = [{ id: 's1', userId: 7 }, { id: 's2', userId: 8 }];
  await assert.rejects(authService.revokeSession(7, 's2'), { status: 404 });
  assert.equal(await authService.revokeSession(7, 's1'), true);
  assert.equal(db.sessions.length, 1);
});

test('ลบบัญชี: ADMIN ลบไม่ได้, รหัสผิดลบไม่ได้', async () => {
  const bcrypt = (await import('bcrypt')).default;
  const hash = await bcrypt.hash('Passw0rd!', 4);
  db.users.set(7, { id: 7, role: 'USER', password: hash });
  db.users.set(8, { id: 8, role: 'ADMIN', password: hash });
  await assert.rejects(authService.deleteAccount(8, { password: 'Passw0rd!' }), { code: 'ADMIN_PROTECTED' });
  await assert.rejects(authService.deleteAccount(7, { password: 'wrong' }), { code: 'WRONG_PASSWORD' });
  assert.equal(db.users.has(7), true);
  await authService.deleteAccount(7, { password: 'Passw0rd!' });
  assert.equal(db.users.has(7), false);
});
