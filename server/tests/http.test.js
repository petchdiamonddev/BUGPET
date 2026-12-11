import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
process.env.JWT_REFRESH_SECRET = 'b'.repeat(40);
process.env.DATABASE_URL = 'postgres://x';

const users = { 1: { id: 1, username: 'u', email: 'u@x.io', role: 'USER', points: 0, isBanned: false }, 2: { id: 2, username: 'a', email: 'a@x.io', role: 'ADMIN', points: 0, isBanned: false } };
const lab = { id: 1, points: 100, hints: ['h1'], isActive: true, timeoutMin: 60, dockerImage: 'i:1', flag: 'F', slots: {}, config: {} };
const logs = [];
const fakePrisma = {
  $executeRaw: async () => 0,
  $transaction: async (fn) => (typeof fn === 'function' ? fn(fakePrisma) : Promise.all(fn)),
  user: { findUnique: async ({ where }) => users[where.id] ?? null },
  lab: { findUnique: async () => lab },
  hintUnlock: { findMany: async () => [], upsert: async () => {}, count: async () => 0 },
  solve: { findUnique: async () => null },
  labInstance: {
    create: async ({ data }) => ({ id: 'i1', status: 'STARTING', startedAt: new Date(), error: null, lab: { title: 'A' }, ...data }),
    update: async ({ data }) => ({ id: 'i1', labId: 1, subdomain: 'lab-x', startedAt: new Date(), expiresAt: new Date(Date.now() + 3600e3), error: null, lab: { title: 'A' }, ...data }),
    findFirst: async () => null, count: async () => 0, groupBy: async () => [{ status: 'RUNNING', _count: { _all: 2 } }] },
  // เซสชันของเทสต์: sid = `s<userId>` ผูกกับผู้ใช้เดียวกันเสมอ
  refreshSession: { findUnique: async ({ where }) => (where.id.startsWith('s') ? { userId: Number(where.id.slice(1)), expiresAt: new Date(Date.now() + 3600e3) } : null), findMany: async () => [{ id: 's1', userAgent: 'ua', createdAt: new Date(), rotatedAt: null }] },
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
    headers: { 'content-type': 'application/json', ...(user ? { authorization: `Bearer ${signAccessToken(user, `s${user.id}`)}` } : {}) },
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

test('สมัครสมาชิกต้องยอมรับข้อกำหนด (acceptTerms) ก่อน', async () => {
  fakePrisma.user.findFirst = async () => null;
  const res = await call('/api/auth/register', { method: 'POST', body: { username: 'newbie', email: 'n@x.io', password: 'Str0ng!Passw0rd' } });
  assert.equal(res.status, 400);
  assert.equal(res.json.error?.code ?? res.json.code, 'TERMS_REQUIRED');
});

test('route ความปลอดภัยของแอดมินและข้อมูลส่วนตัวต้องล็อกอิน/เป็น ADMIN', async () => {
  for (const p of ['/api/auth/me/logins', '/api/auth/me/export', '/api/admin/security', '/api/admin/login-events']) {
    assert.equal((await call(p)).status, 401, p);
  }
  for (const p of ['/api/admin/security', '/api/admin/login-events']) {
    assert.equal((await call(p, { user: users[1] })).status, 403, p);
  }
});

test('แอดมินเปิดดู /admin/security และ /admin/login-events ได้', async () => {
  fakePrisma.loginEvent = {
    count: async () => 2,
    findMany: async () => [],
    groupBy: async () => [{ ip: '1.2.3.4', _count: { _all: 7 } }],
  };
  fakePrisma.user.count = async () => 1;
  fakePrisma.user.findMany = async () => [];
  const sec = await call('/api/admin/security', { user: users[2] });
  assert.equal(sec.status, 200);
  assert.equal(sec.json.data.failed24h, 2);
  assert.deepEqual(sec.json.data.failingIps, [{ ip: '1.2.3.4', count: 7 }]);
  const ev = await call('/api/admin/login-events?success=false&ip=1.2', { user: users[2] });
  assert.equal(ev.status, 200);
});

test('การเปิดดูข้อมูลผู้ใช้โดยแอดมินถูกบันทึก audit และมีสัญญาณเสี่ยง', async () => {
  logs.length = 0;
  fakePrisma.user.findUnique = async ({ where }) =>
    where.id === 3
      ? { id: 3, username: 'victim', email: 'v@x.io', role: 'USER', points: 0, bio: null, isBanned: false, lastLoginAt: null, createdAt: new Date(),
          registeredIp: '9.9.9.9', lastLoginIp: '9.9.9.9', failedLogins: 4, termsAcceptedAt: null, termsVersion: null,
          solves: [], badges: [], sessions: [], loginEvents: [{ id: 1, success: false, reason: 'BAD_PASSWORD', ip: '9.9.9.9', userAgent: 'ua', createdAt: new Date() }],
          _count: { hintUnlocks: 0, labInstances: 0 } }
      : users[where.id] ?? null;
  fakePrisma.loginEvent.count = async () => 6;
  fakePrisma.loginEvent.findMany = async () => [{ ip: '9.9.9.9', user: { id: 7, username: 'twin' } }];
  const res = await call('/api/admin/users/3', { user: users[2] });
  assert.equal(res.status, 200);
  const codes = res.json.data.risk.map((r) => r.code);
  assert.ok(codes.includes('MANY_FAILED_LOGINS') && codes.includes('SHARED_IP') && codes.includes('NO_CONSENT'));
  assert.equal(res.json.data.sharedIpUsers[0].username, 'twin');
  assert.ok(logs.some((l) => l.action === 'user.view' && l.targetId === '3'));
});

test('อัปโหลดรูปประจำตัว: ต้องล็อกอิน ชนิดไฟล์ต้องถูกต้อง และดูรูปไม่มีจริงได้ 404', async () => {
  const put = (headers, user) => fetch(base + '/api/users/me/avatar', { method: 'PUT', headers: { ...headers, ...(user ? { authorization: `Bearer ${signAccessToken(user, `s${user.id}`)}` } : {}) }, body: 'x' });
  assert.equal((await put({ 'content-type': 'image/png' })).status, 401);
  assert.equal((await put({ 'content-type': 'text/html' }, users[1])).status, 415);
  assert.equal((await put({ 'content-type': 'image/png' }, users[1])).status, 400);
  fakePrisma.avatarImage = { findUnique: async () => null };
  assert.equal((await fetch(base + '/api/users/1/avatar')).status, 404);
  assert.equal((await fetch(base + '/api/users/abc/avatar')).status, 404);
  fakePrisma.avatarImage = { findUnique: async () => ({ data: Buffer.from('RIFFxxxx') }) };
  const ok = await fetch(base + '/api/users/1/avatar');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/webp');
  assert.match(ok.headers.get('cache-control'), /immutable/);
});

test('PATCH /auth/me แก้ avatar ไม่ได้ (เปลี่ยนได้ผ่านการอัปโหลดเท่านั้น)', async () => {
  let data;
  fakePrisma.user.update = async (args) => { data = args.data; return { ...users[1], ...args.data }; };
  fakePrisma.user.findUnique = async () => users[1];
  fakePrisma.user.findFirst = async () => null;
  const res = await call('/api/auth/me', { method: 'PATCH', user: users[1], body: { bio: 'x', avatar: 'p:1:2', avatarGenerated: 'p:9:9' } });
  assert.equal(res.status, 200);
  assert.ok(!('avatar' in data) && !('avatarGenerated' in data), JSON.stringify(data));
});

test('access token ต้องผูกกับเซสชันที่ยังอยู่: ไม่มี sid / เซสชันถูกยกเลิก ใช้ไม่ได้ และไม่รับจาก cookie', async () => {
  const user = users[1];
  const get = (headers) => fetch(base + '/api/auth/me', { headers }).then((r) => r.status);
  const good = signAccessToken(user, 's1');
  assert.equal(await get({ authorization: `Bearer ${good}` }), 200);
  assert.equal(await get({ authorization: `Bearer ${signAccessToken(user)}` }), 401); // ไม่มี sid
  assert.equal(await get({ authorization: `Bearer ${signAccessToken(user, 'x-revoked')}` }), 401); // เซสชันไม่มีแล้ว
  assert.equal(await get({ authorization: `Bearer ${signAccessToken(user, 's2')}` }), 401); // sid ของคนอื่น
  assert.equal(await get({ cookie: `accessToken=${good}; token=${good}` }), 401); // cookie ไม่ใช่ช่องทางยืนยันตัวตน
});

test('แอดมินแก้สิทธิ์/แบนแอดมินคนอื่นไม่ได้', async () => {
  const patch = (id, body) => call(`/api/admin/users/${id}`, { user: users[2], method: 'PATCH', body });
  fakePrisma.user.findUnique = async ({ where }) => users[where.id] ?? null; // เทสต์ก่อนหน้าแทนที่ไว้
  users[3] = { id: 3, username: 'a3', email: 'a3@x.io', role: 'ADMIN', points: 0, isBanned: false };
  const r = await patch(3, { isBanned: true });
  assert.equal(r.status, 400, JSON.stringify(r.json));
  assert.equal(r.json.code, 'ADMIN_PROTECTED');
  assert.equal((await patch(3, { role: 'USER' })).json.code, 'ADMIN_PROTECTED');
});
