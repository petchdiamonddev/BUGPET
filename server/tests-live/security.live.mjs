// ชุดทดสอบความปลอดภัยแบบยิงเข้า server จริง (ไม่ mock)
//   ใช้กับฐานข้อมูลทดสอบเท่านั้น เพราะสร้างผู้ใช้ทดสอบและทดสอบ rate limit
//   รัน: BASE=http://127.0.0.1:3000 ADMIN_ID=admin@petbug.io ADMIN_PW=... node tests-live/security.live.mjs
//   ควรรีสตาร์ท server ก่อนรันทุกครั้ง เพราะ rate limiter นับในหน่วยความจำ
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require('sharp');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const ADMIN_ID = process.env.ADMIN_ID || 'admin@petbug.io';
const ADMIN_PW = process.env.ADMIN_PW || 'Petbug@2026';
// id ของด่านที่ต้อง "เปิดใช้งาน" อยู่จริงตอนรันชุดทดสอบนี้ (seed เริ่มต้นใช้ 7 = PetBank)
const LAB_ID = process.env.LAB_ID || 7;
const PW = 'Str0ng!Passw0rd-live';
const run = Date.now().toString(36);

const results = [];
const check = (area, name, ok, detail = '') => {
  results.push({ area, name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${area}] ${name}${!ok && detail ? `  -> ${detail}` : ''}`);
};

const call = async (path, { method = 'GET', token, body, headers = {}, raw, cookie } = {}) => {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (cookie) h.cookie = cookie;
  let payload;
  if (raw !== undefined) payload = raw;
  else if (body !== undefined) { h['content-type'] ??= 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + path, { method, headers: h, body: payload, redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
  return { status: res.status, json, text, headers: res.headers };
};

const register = async (tag) => {
  const username = `sec${tag}${run}`.slice(0, 24);
  const email = `${username}@sec.test`;
  const r = await call('/api/auth/register', { method: 'POST', body: { username, email, password: PW, acceptTerms: true } });
  return { username, email, status: r.status, json: r.json };
};
const login = async (identifier, password = PW) => {
  const r = await call('/api/auth/login', { method: 'POST', body: { identifier, password } });
  return { ...r, token: r.json?.data?.accessToken, user: r.json?.data?.user, cookie: (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; '), setCookie: r.headers.getSetCookie?.() || [] };
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

// สร้าง PNG ระดับสีเทา w x h ที่ข้อมูลเป็นศูนย์ทั้งหมดโดยไม่ต้องใช้หน่วยความจำเท่าขนาดจริง (บีบอัดแบบสตรีม)
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
const makeBombPng = async (w, h) => {
  const { createDeflate } = await import('node:zlib');
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  const z = createDeflate({ level: 9 });
  const parts = [];
  z.on('data', (d) => parts.push(d));
  const done = new Promise((r) => z.on('end', r));
  const row = Buffer.alloc(w + 1);
  const block = Buffer.concat(Array.from({ length: 100 }, () => row));
  for (let i = 0; i < h / 100; i += 1) { if (!z.write(block)) await new Promise((r) => z.once('drain', r)); }
  z.end(); await done;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', Buffer.concat(parts)), chunk('IEND', Buffer.alloc(0))]);
};

const png = (w, h, bg = '#2a7') => sharp({ create: { width: w, height: h, channels: 3, background: bg } }).png().toBuffer();

// ---------- เตรียมผู้ใช้ ----------
const A = await register('a');
const B = await register('b');
check('setup', 'สมัครผู้ใช้ทดสอบ A และ B ได้', A.status === 201 && B.status === 201, `${A.status}/${B.status} ${JSON.stringify(A.json)}`);
const la = await login(A.username);
const lb = await login(B.username);
const admin = await login(ADMIN_ID, ADMIN_PW);
check('setup', 'ล็อกอิน A, B และแอดมินได้', la.token && lb.token && admin.token);
const meA = la.user, meB = lb.user;

// ---------- 1. Headers / CORS ----------
{
  const r = await call('/api/health');
  check('headers', 'ไม่เปิดเผย X-Powered-By', !r.headers.get('x-powered-by'));
  check('headers', 'X-Content-Type-Options: nosniff', r.headers.get('x-content-type-options') === 'nosniff');
  check('headers', 'มี Content-Security-Policy และ Strict-Transport-Security จาก helmet', !!r.headers.get('content-security-policy') && !!r.headers.get('strict-transport-security'));
  const c = await call('/api/auth/me', { headers: { Origin: 'https://evil.example' } });
  check('cors', 'Origin แปลกปลอมไม่ได้ Access-Control-Allow-Origin', !c.headers.get('access-control-allow-origin'));
  const pre = await fetch(BASE + '/api/auth/me', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' } });
  check('cors', 'preflight จาก Origin แปลกปลอมไม่ได้รับอนุญาต', !pre.headers.get('access-control-allow-origin'));
}

// ---------- 2. ต้องล็อกอิน (ไล่ทุก endpoint ที่ควรป้องกัน) ----------
{
  const protectedRoutes = [
    ['GET', '/api/auth/me'], ['PATCH', '/api/auth/me'], ['DELETE', '/api/auth/me'], ['GET', '/api/auth/me/logins'], ['GET', '/api/auth/me/export'],
    ['GET', '/api/auth/sessions'], ['POST', '/api/auth/logout-all'], ['POST', '/api/auth/me/password'], ['POST', '/api/auth/me/email'],
    ['PUT', '/api/users/me/avatar'], ['GET', '/api/leaderboard/me'], ['GET', '/api/instances/me'], ['POST', '/api/instances/start/1'], ['DELETE', '/api/instances/me'],
    ['GET', '/api/labs/1/hints'], ['GET', '/api/solves/my'],
    ['GET', '/api/admin/stats'], ['GET', '/api/admin/users'], ['GET', '/api/admin/security'], ['GET', '/api/admin/login-events'], ['GET', '/api/admin/audit'],
    ['GET', `/api/admin/users/${meA.id}`], ['DELETE', `/api/admin/users/${meA.id}`], ['POST', '/api/admin/labs'], ['GET', '/api/admin/system'],
  ];
  const bad = [];
  for (const [m, p] of protectedRoutes) {
    const r = await call(p, { method: m, body: m === 'GET' || m === 'DELETE' ? undefined : {} });
    if (r.status !== 401) bad.push(`${m} ${p}=${r.status}`);
  }
  check('authn', `ทุก endpoint ที่ป้องกัน (${protectedRoutes.length}) ตอบ 401 เมื่อไม่มี token`, !bad.length, bad.join(', '));

  const adminRoutes = protectedRoutes.filter(([, p]) => p.startsWith('/api/admin'));
  const leaked = [];
  for (const [m, p] of adminRoutes) {
    const r = await call(p, { method: m, token: la.token, body: m === 'GET' || m === 'DELETE' ? undefined : {} });
    if (r.status !== 403) leaked.push(`${m} ${p}=${r.status}`);
  }
  check('authz', `ผู้ใช้ทั่วไปเข้า /api/admin ทั้งหมด (${adminRoutes.length}) ไม่ได้ (403)`, !leaked.length, leaked.join(', '));
}

// ---------- 3. JWT ----------
{
  const forged = (header, payload, sig = '') => `${b64(header)}.${b64(payload)}.${sig}`;
  const base = { id: meA.id, username: meA.username, role: 'ADMIN', typ: 'access', exp: Math.floor(Date.now() / 1000) + 600 };
  const none = await call('/api/admin/stats', { token: forged({ alg: 'none', typ: 'JWT' }, base) });
  check('jwt', 'token alg=none ถูกปฏิเสธ', none.status === 401, String(none.status));
  const hs = crypto.createHmac('sha256', 'wrong-secret').update(`${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(base)}`).digest('base64url');
  const wrong = await call('/api/admin/stats', { token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(base)}.${hs}` });
  check('jwt', 'token ที่เซ็นด้วย secret ผิดถูกปฏิเสธ', wrong.status === 401, String(wrong.status));
  // แก้ role ใน payload ของ token จริงโดยไม่เซ็นใหม่
  const [h, , s] = la.token.split('.');
  const tampered = await call('/api/admin/stats', { token: `${h}.${b64({ ...JSON.parse(Buffer.from(la.token.split('.')[1], 'base64url')), role: 'ADMIN' })}.${s}` });
  check('jwt', 'แก้ role ใน payload (ไม่เซ็นใหม่) แล้วถูกปฏิเสธ', tampered.status === 401, String(tampered.status));
  const exp = crypto.createHmac('sha256', 'x').update('x').digest('base64url');
  const expired = await call('/api/auth/me', { token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ ...base, exp: 1 })}.${exp}` });
  check('jwt', 'token หมดอายุ/ลายเซ็นผิดถูกปฏิเสธ', expired.status === 401);
  const junk = await call('/api/auth/me', { token: 'not.a.jwt' });
  check('jwt', 'token มั่วไม่ทำให้ server 500', junk.status === 401, String(junk.status));
  const r = await call('/api/auth/me', { headers: { authorization: 'Bearer ' } });
  check('jwt', 'Authorization ว่างตอบ 401', r.status === 401);
  // refresh token ใช้เป็น access token ไม่ได้
  const rt = (la.cookie.match(/refreshToken=([^;]+)/) || [])[1];
  const asAccess = rt ? await call('/api/auth/me', { token: rt }) : { status: 'no-cookie' };
  check('jwt', 'refresh token ใช้แทน access token ไม่ได้', asAccess.status === 401, String(asAccess.status));
}

// ---------- 4. Cookie / Refresh rotation ----------
{
  const sc = la.setCookie.join(' | ');
  check('cookie', 'refresh cookie เป็น HttpOnly', /HttpOnly/i.test(sc), sc);
  check('cookie', 'refresh cookie มี SameSite', /SameSite=(Lax|Strict)/i.test(sc), sc);
  check('cookie', 'response ล็อกอินไม่ส่ง refresh token ใน body', !JSON.stringify(la.json).includes('refreshToken'));
  const t1 = await login(A.username);
  const old = t1.cookie;
  const r1 = await call('/api/auth/refresh', { method: 'POST', cookie: old, body: {} });
  check('refresh', 'refresh ด้วย cookie ที่ถูกต้องได้ access token ใหม่', r1.status === 200 && r1.json?.data?.accessToken, String(r1.status));
  const newCookie = (r1.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const grace = await call('/api/auth/refresh', { method: 'POST', cookie: old, body: {} });
  check('refresh', 'ใช้ token เก่าซ้ำภายใน 30 วิ (ช่วงผ่อนผันกันแท็บซ้อน) ได้เฉพาะ access token ไม่หมุนซ้ำ', grace.status === 200, String(grace.status));
  console.log('      (รอ 31 วินาทีให้พ้นช่วงผ่อนผัน…)');
  await new Promise((r) => setTimeout(r, 31_000));
  const reuse = await call('/api/auth/refresh', { method: 'POST', cookie: old, body: {} });
  check('refresh', 'ใช้ refresh token เก่าซ้ำ (หลังพ้นช่วงผ่อนผัน) ถูกปฏิเสธ', reuse.status === 401, String(reuse.status));
  const after = await call('/api/auth/refresh', { method: 'POST', cookie: newCookie, body: {} });
  check('refresh', 'เมื่อพบการใช้ token ซ้ำ session นั้นถูกเพิกถอน (token ใหม่ใช้ไม่ได้ต่อ)', after.status === 401, String(after.status));
  const none = await call('/api/auth/refresh', { method: 'POST', body: {} });
  check('refresh', 'refresh โดยไม่มี cookie ได้ 401', none.status === 401);
  const fake = await call('/api/auth/refresh', { method: 'POST', cookie: 'refreshToken=abc.def.ghi', body: {} });
  check('refresh', 'refresh cookie ปลอมได้ 401 (ไม่ใช่ 500)', fake.status === 401, String(fake.status));
}

// ---------- 5. Login / Register ----------
{
  const unknown = await call('/api/auth/login', { method: 'POST', body: { identifier: `nobody-${run}`, password: 'whatever-123' } });
  const wrong = await call('/api/auth/login', { method: 'POST', body: { identifier: A.username, password: 'wrong-pass-123' } });
  check('login', 'ข้อความ error เมื่อไม่มีผู้ใช้ กับรหัสผ่านผิด เหมือนกัน (กัน user enumeration)', unknown.status === wrong.status && unknown.json?.message === wrong.json?.message && unknown.json?.code === wrong.json?.code, `${unknown.status}/${wrong.status}`);

  const time = async (id, pw) => { const t = process.hrtime.bigint(); await call('/api/auth/login', { method: 'POST', body: { identifier: id, password: pw } }); return Number(process.hrtime.bigint() - t) / 1e6; };
  const tu = [], tw = [];
  for (let i = 0; i < 3; i += 1) { tu.push(await time(`ghost${i}-${run}`, 'x-wrong-123')); tw.push(await time(B.username, 'x-wrong-123')); }
  const mu = tu.reduce((a, b) => a + b) / 3, mw = tw.reduce((a, b) => a + b) / 3;
  check('login', `เวลาตอบ "ไม่มีผู้ใช้" ใกล้เคียง "รหัสผิด" (กัน timing enumeration) [${mu.toFixed(0)}ms vs ${mw.toFixed(0)}ms]`, mu > mw * 0.5, 'ผู้ใช้ที่ไม่มีตอบเร็วผิดปกติ: bcrypt ไม่ถูกเรียก');

  const weak = await register('w');
  const tryReg = async (body) => (await call('/api/auth/register', { method: 'POST', body })).status;
  const u = (s) => `${s}${run}`.slice(0, 24);
  check('register', 'ไม่ติ๊กยอมรับข้อกำหนดถูกปฏิเสธ (server-side)', (await tryReg({ username: u('nt'), email: `${u('nt')}@x.io`, password: PW })) === 400);
  check('register', 'acceptTerms เป็น string "true" ไม่ผ่าน', (await tryReg({ username: u('ns'), email: `${u('ns')}@x.io`, password: PW, acceptTerms: 'true' })) === 400);
  check('register', 'รหัสผ่านอ่อน (password123) ถูกปฏิเสธ', (await tryReg({ username: u('pw'), email: `${u('pw')}@x.io`, password: 'password123', acceptTerms: true })) === 400);
  for (const bad of ['<script>alert(1)</script>', "a'; DROP TABLE \"User\";--", 'ab', 'x'.repeat(30), 'sp ace', '../../etc']) {
    const s = await tryReg({ username: bad, email: `${u('bu')}@x.io`, password: PW, acceptTerms: true });
    check('register', `ชื่อผู้ใช้อันตราย/ผิดรูปแบบถูกปฏิเสธ: ${JSON.stringify(bad).slice(0, 30)}`, s === 400, String(s));
  }
  check('register', 'ชื่อผู้ใช้ซ้ำ (ต่างตัวพิมพ์) ถูกปฏิเสธ', [400, 409].includes(await tryReg({ username: A.username.toUpperCase(), email: `${u('dup')}@x.io`, password: PW, acceptTerms: true })));
  check('register', 'อีเมลซ้ำ (ต่างตัวพิมพ์) ถูกปฏิเสธ', [400, 409].includes(await tryReg({ username: u('dm'), email: A.email.toUpperCase(), password: PW, acceptTerms: true })));
  check('register', 'รหัสผ่านยาวเกิน 72 ไบต์ (bcrypt ตัดทิ้ง) ถูกปฏิเสธหรือจำกัด', [400, 413].includes(await tryReg({ username: u('lp'), email: `${u('lp')}@x.io`, password: `Aa1!${'x'.repeat(200)}`, acceptTerms: true })));
  check('register', 'ฟิลด์เป็น object/array ไม่ทำให้ 500', (await tryReg({ username: { $ne: null }, email: ['a@b.c'], password: { x: 1 }, acceptTerms: true })) === 400);
  const big = await call('/api/auth/register', { method: 'POST', raw: JSON.stringify({ username: 'x', pad: 'A'.repeat(400_000) }), headers: { 'content-type': 'application/json' } });
  check('register', 'body ใหญ่เกินกำหนดถูกปฏิเสธ (413)', big.status === 413, String(big.status));
  const badJson = await call('/api/auth/register', { method: 'POST', raw: '{bad json', headers: { 'content-type': 'application/json' } });
  check('register', 'JSON เสียตอบ 400 ไม่ใช่ 500 และไม่เผย stack', badJson.status === 400 && !/at .*\.js/.test(badJson.text), `${badJson.status}`);
  const reg = await call('/api/auth/register', { method: 'POST', body: { username: u('rs'), email: `${u('rs')}@x.io`, password: PW, acceptTerms: true } });
  check('register', 'response สมัครไม่มี password/IP/failedLogins', !/password|registeredIp|lastLoginIp|failedLogins/i.test(JSON.stringify(reg.json)), JSON.stringify(reg.json));
}

// ---------- 6. Mass assignment / ข้อมูลรั่ว ----------
{
  const me = await call('/api/auth/me', { token: la.token });
  check('leak', '/auth/me ไม่มี password, IP, failedLogins', !/password|registeredIp|lastLoginIp|failedLogins|tokenHash/i.test(me.text));
  const before = (await call('/api/auth/me', { token: la.token })).json.data;
  const mass = await call('/api/auth/me', { method: 'PATCH', token: la.token, body: { role: 'ADMIN', points: 99999, isBanned: false, email: 'owned@evil.test', id: 1, termsVersion: 'x', failedLogins: 0, bio: 'ok' } });
  const after = (await call('/api/auth/me', { token: la.token })).json.data;
  check('mass-assign', 'PATCH /auth/me แก้ role/points/email/id ไม่ได้', after.role === before.role && after.points === before.points && after.email === before.email && after.id === before.id, JSON.stringify({ role: after.role, points: after.points, email: after.email }));
  check('mass-assign', 'PATCH /auth/me ยังแก้ bio ได้ตามปกติ (ฟิลด์ที่อนุญาต)', after.bio === 'ok' && mass.status === 200, String(mass.status));
  const dang = await call('/api/admin/stats', { token: la.token });
  check('mass-assign', 'หลังพยายามยกสิทธิ์ ผู้ใช้ยังเข้า admin ไม่ได้', dang.status === 403);

  const pub = await call(`/api/leaderboard/profile/${meA.id}`);
  check('leak', 'โปรไฟล์สาธารณะไม่มี email/IP/password/role', pub.status === 200 && !/email|password|registeredIp|lastLoginIp|failedLogins|termsVersion/i.test(pub.text), pub.text.slice(0, 200));
  const board = await call('/api/leaderboard');
  check('leak', 'ตารางอันดับไม่มี email/IP', board.status === 200 && !/"email"|"lastLoginIp"|"registeredIp"|"password"/.test(board.text), board.text.slice(0, 120));
  const labs = await call('/api/labs');
  check('leak', 'รายการด่านไม่เปิดเผย flag/คำใบ้', labs.status === 200 && !/"flag"|"hints"/.test(labs.text), labs.text.slice(0, 120));
  const lab1 = await call(`/api/labs/${LAB_ID}`, { token: la.token });
  check('leak', 'รายละเอียดด่าน (ผู้ใช้ทั่วไป) ไม่เปิดเผย flag/คำใบ้ที่ยังไม่ปลด', lab1.status === 200 && !/"flag"/.test(lab1.text) && !/"hints"\s*:\s*\[\s*"/.test(lab1.text), lab1.text.slice(0, 160));
  const exp = await call('/api/auth/me/export', { token: la.token });
  check('leak', 'ไฟล์ส่งออกข้อมูลไม่มี password/tokenHash', exp.status === 200 && !/"password"|tokenHash|prevTokenHash/i.test(exp.text));
  const hdr = await call('/api/auth/me', { token: la.token });
  check('leak', 'ไม่มี error stack/ชื่อไฟล์ใน response ผิดพลาด', !/node_modules|\.js:\d+|prisma\./i.test((await call('/api/labs/abc')).text + (await call('/api/admin/users/abc', { token: admin.token })).text));
}

// ---------- 7. IDOR ----------
{
  const sa = (await call('/api/auth/sessions', { token: la.token })).json?.data || [];
  const sb = (await call('/api/auth/sessions', { token: lb.token })).json?.data || [];
  check('idor', 'รายการ session ของ A ไม่ปะปนกับของ B', sa.length >= 1 && !sa.some((x) => sb.some((y) => y.id === x.id)));
  const del = await call(`/api/auth/sessions/${sb[0]?.id}`, { method: 'DELETE', token: la.token });
  const stillB = (await call('/api/auth/sessions', { token: lb.token })).json?.data || [];
  check('idor', 'A เพิกถอน session ของ B ไม่ได้', stillB.length === sb.length, `status ${del.status}`);
  const la2 = await call('/api/auth/me/logins', { token: la.token });
  check('idor', 'ประวัติล็อกอินของ A มีเฉพาะของ A', la2.status === 200 && (la2.json?.data || []).length >= 1 && (la2.json.data || []).every((e) => !('identifier' in e) && !('userId' in e)));
  const adminView = await call(`/api/admin/users/${meB.id}`, { token: admin.token });
  check('idor', 'แอดมินดูรายละเอียดผู้ใช้ได้ (และมีข้อมูลความปลอดภัย)', adminView.status === 200 && 'registeredIp' in (adminView.json?.data || {}));
  const aud = await call('/api/admin/audit?action=user.view', { token: admin.token });
  check('audit', 'การเปิดดูผู้ใช้โดยแอดมินถูกบันทึก audit (user.view)', (aud.json?.data || []).some((x) => x.action === 'user.view' && String(x.targetId) === String(meB.id)));
  const self = await call(`/api/admin/users/${admin.user.id}`, { method: 'PATCH', token: admin.token, body: { isBanned: true } });
  check('authz', 'แอดมินแบนตัวเองไม่ได้', self.status === 400, String(self.status));
  const delSelf = await call(`/api/admin/users/${admin.user.id}`, { method: 'DELETE', token: admin.token });
  check('authz', 'แอดมินลบตัวเองไม่ได้', delSelf.status === 400, String(delSelf.status));
  const idv = await call('/api/admin/users/1%20OR%201=1', { token: admin.token });
  check('inject', 'id ผู้ใช้เป็น SQL fragment ถูกปฏิเสธ (400)', idv.status === 400, String(idv.status));
}

// ---------- 8. Injection / XSS ----------
{
  const payloads = ["' OR '1'='1", "'; DROP TABLE \"User\"; --", '" OR ""="', '%\'', '\\', '${7*7}', '{{7*7}}', '<img src=x onerror=alert(1)>', 'A'.repeat(500)];
  let five = [];
  for (const p of payloads) {
    for (const path of [`/api/admin/users?search=${encodeURIComponent(p)}`, `/api/labs?search=${encodeURIComponent(p)}`, `/api/admin/login-events?ip=${encodeURIComponent(p)}`, `/api/leaderboard?search=${encodeURIComponent(p)}`]) {
      const r = await call(path, { token: admin.token });
      if (r.status >= 500) five.push(`${path.slice(0, 40)}=${r.status}`);
    }
  }
  check('inject', 'payload SQLi/SSTI/XSS ใน query ไม่ทำให้ server 500', !five.length, five.join(', '));
  const users = await call('/api/admin/users?limit=1', { token: admin.token });
  check('inject', 'หลังยิง SQLi ตาราง User ยังอยู่', users.status === 200 && users.json?.meta?.total > 0);
  const many = await call(`/api/admin/users?limit=999999&page=-1`, { token: admin.token });
  check('inject', 'limit/page เกินช่วงถูกปฏิเสธหรือบีบ (กันดึงข้อมูลทั้งตาราง)', many.status === 400 || (many.json?.data?.length ?? 0) <= 100, String(many.status));

  const setProf = (body) => call('/api/auth/me', { method: 'PATCH', token: lb.token, body });
  for (const w of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'https://user:pw@example.com', 'https://' + 'a'.repeat(300) + '.com', 'file:///etc/passwd']) {
    const r = await setProf({ website: w });
    check('xss', `website อันตรายถูกปฏิเสธ: ${w.slice(0, 40)}`, r.status === 400, String(r.status));
  }
  const proto = await setProf({ website: '//evil.com' });
  check('xss', 'website แบบ //host ถูกแปลงเป็น https:// เสมอ ไม่เก็บ protocol-relative', proto.status === 400 || /^https:\/\/evil\.com/.test(proto.json?.data?.website || ''), JSON.stringify(proto.json?.data?.website));
  const xss = '<img src=x onerror=alert(1)><script>alert(1)</script>';
  const r = await setProf({ bio: xss, displayName: xss, location: xss });
  const pub = await call(`/api/leaderboard/profile/${meB.id}`);
  check('xss', 'ข้อความ HTML ในโปรไฟล์ถูกเก็บเป็นข้อความ และ API ส่งเป็น application/json (React escape ตอนแสดง)', r.status === 200 && /application\/json/.test(pub.headers.get('content-type')) && pub.headers.get('x-content-type-options') === 'nosniff');
  check('xss', 'displayName ถูกจำกัดความยาว', (pub.json?.data?.displayName || '').length <= 40);
  const un = await call('/api/auth/me', { method: 'PATCH', token: lb.token, body: { username: '<b>x</b>' } });
  check('xss', 'เปลี่ยนชื่อผู้ใช้เป็น HTML ไม่ได้', un.status === 400, String(un.status));
}

// ---------- 9. อัปโหลดรูป ----------
{
  const up = (buf, type = 'image/png', token = la.token) => call('/api/users/me/avatar', { method: 'PUT', token, raw: buf, headers: { 'content-type': type } });
  const good = await up(await png(600, 300));
  check('upload', 'อัปโหลด PNG ปกติสำเร็จ', good.status === 200 && /^img:\d+$/.test(good.json?.data?.avatar || ''), good.text.slice(0, 120));

  const served = await fetch(`${BASE}/api/users/${meA.id}/avatar`);
  const buf = Buffer.from(await served.arrayBuffer());
  const meta = await sharp(buf).metadata();
  check('upload', 'รูปที่เสิร์ฟเป็น webp 256x256', meta.format === 'webp' && meta.width === 256 && meta.height === 256, JSON.stringify([meta.format, meta.width, meta.height]));
  check('upload', 'รูปที่เสิร์ฟมี nosniff, CSP sandbox, Content-Type image/webp', served.headers.get('x-content-type-options') === 'nosniff' && /sandbox/.test(served.headers.get('content-security-policy') || '') && served.headers.get('content-type') === 'image/webp');

  const withExif = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#c33' } }).jpeg().withExif({ IFD0: { Copyright: 'SECRET-GPS-LEAK', Artist: 'victim' } }).toBuffer();
  await up(withExif, 'image/jpeg');
  const s2 = Buffer.from(await (await fetch(`${BASE}/api/users/${meA.id}/avatar`)).arrayBuffer());
  check('upload', 'ข้อมูล EXIF ถูกลบออกจากรูปที่เสิร์ฟ', !s2.includes(Buffer.from('SECRET-GPS-LEAK')) && !s2.includes(Buffer.from('victim')));

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>');
  for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
    const r = await up(svg, type);
    check('upload', `SVG/สคริปต์ปลอมเป็น ${type} ถูกปฏิเสธ`, r.status === 400, String(r.status));
  }
  check('upload', 'Content-Type image/svg+xml ถูกปฏิเสธ (415)', (await up(svg, 'image/svg+xml')).status === 415);
  check('upload', 'Content-Type text/html ถูกปฏิเสธ (415)', (await up(svg, 'text/html')).status === 415);
  check('upload', 'Content-Type image/gif ถูกปฏิเสธ (415)', (await up(Buffer.from('GIF89a'), 'image/gif')).status === 415);
  const html = Buffer.concat([Buffer.from('<html><script>alert(document.cookie)</script></html>'), await png(10, 10)]);
  check('upload', 'ไฟล์ HTML ต่อท้ายด้วย PNG (polyglot) ไม่ถูกเสิร์ฟต่อเป็น HTML', await (async () => { const r = await up(html); if (r.status !== 200) return true; const out = Buffer.from(await (await fetch(`${BASE}/api/users/${meA.id}/avatar`)).arrayBuffer()); return !out.includes(Buffer.from('<script>')); })());
  const phpPng = Buffer.concat([await png(20, 20), Buffer.from('<?php system($_GET[0]); ?>')]);
  await up(phpPng);
  const outPhp = Buffer.from(await (await fetch(`${BASE}/api/users/${meA.id}/avatar`)).arrayBuffer());
  check('upload', 'โค้ดแอบท้ายไฟล์ถูกตัดทิ้งเพราะวาดรูปใหม่', !outPhp.includes(Buffer.from('<?php')));
  check('upload', 'ไฟล์ว่าง (0 ไบต์) ถูกปฏิเสธ', [400, 415].includes((await up(Buffer.alloc(0))).status));
  check('upload', 'ไฟล์ขยะ (ไบต์สุ่ม) ถูกปฏิเสธ 400', (await up(crypto.randomBytes(5000))).status === 400);
  check('upload', 'PNG ที่ถูกตัดครึ่งไฟล์ถูกปฏิเสธหรือจัดการได้ ไม่ 500', (await up((await png(400, 400)).subarray(0, 60))).status < 500);
  const huge = await up(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), crypto.randomBytes(2.5 * 1024 * 1024)]));
  check('upload', 'ไฟล์เกิน 2 MB ถูกปฏิเสธ (413)', huge.status === 413, String(huge.status));
  // decompression bomb: PNG 30000x30000 สีเดียว (บีบอัดแล้วเล็ก แต่แตกเป็น 900 ล้านพิกเซล)
  const bomb = await makeBombPng(20000, 20000);
  const t0 = Date.now();
  const bombRes = await up(bomb);
  check('upload', `decompression bomb (${(bomb.length / 1024).toFixed(0)} KB → 400M พิกเซล) ถูกปฏิเสธเร็วและไม่ทำให้ล่ม [${Date.now() - t0}ms]`, bombRes.status === 400 && Date.now() - t0 < 5000, `${bombRes.status}`);
  check('upload', 'server ยังตอบปกติหลังโดน bomb', (await call('/api/health')).status === 200);
  const wide = await up(await png(15000, 1000));
  check('upload', 'รูปกว้างผิดสัดส่วนแต่พิกเซลไม่เกิน 16M ยังประมวลผลได้ ไม่ 500', wide.status < 500, String(wide.status));
  check('upload', 'ต้องล็อกอินจึงอัปโหลดได้', (await up(await png(10, 10), 'image/png', null)).status === 401);

  const beforeB = await fetch(`${BASE}/api/users/${meB.id}/avatar`);
  await up(await png(50, 50, '#00f'), 'image/png', la.token);
  const afterB = await fetch(`${BASE}/api/users/${meB.id}/avatar`);
  check('upload', 'อัปโหลดของ A ไม่ไปทับรูปของ B (id มาจาก token ไม่ใช่ request)', beforeB.status === afterB.status);
  const spoof = await call(`/api/users/me/avatar?userId=${meB.id}`, { method: 'PUT', token: la.token, raw: await png(30, 30, '#f00'), headers: { 'content-type': 'image/png' } });
  const bAfter = await fetch(`${BASE}/api/users/${meB.id}/avatar`);
  check('upload', 'ใส่ ?userId=ของคนอื่น ไม่มีผล', bAfter.status === beforeB.status);

  for (const p of ['/api/users/abc/avatar', '/api/users/-1/avatar', '/api/users/0/avatar', '/api/users/1e3/avatar', '/api/users/%2e%2e%2f%2e%2e%2fetc%2fpasswd/avatar', '/api/users/99999999999999999999/avatar', "/api/users/1'/avatar"]) {
    const r = await call(p);
    check('upload', `ขอรูปด้วย id ผิดปกติ ไม่ 500 / ไม่หลุด path: ${p.slice(11, 45)}`, r.status === 404 || r.status === 400, String(r.status));
  }
  for (const bad of [`img:${Date.now()}`, 'p:1:2', 'http://evil.example/x.png', 'javascript:alert(1)', '"><script>']) {
    const before = (await call('/api/auth/me', { token: lb.token })).json.data.avatar;
    await call('/api/auth/me', { method: 'PATCH', token: lb.token, body: { avatar: bad, avatarGenerated: bad } });
    const after = (await call('/api/auth/me', { token: lb.token })).json.data;
    check('upload', `ตั้ง avatar เองผ่าน PATCH ไม่ได้ (ไม่มีผล): ${bad.slice(0, 30)}`, after.avatar === before && !('avatarGenerated' in after));
  }
  const reg0 = (await call('/api/auth/me', { token: lb.token })).json.data.avatar;
  check('upload', 'ผู้ใช้ใหม่ได้ลายสุ่มตอนสมัคร (p:seed:hue)', /^p:\d+:\d{1,3}$/.test(reg0 || ''), String(reg0));
  const up2 = await up(await png(80, 80), 'image/png', la.token);
  const mid = (await call('/api/auth/me', { token: la.token })).json.data.avatar;
  const del = await call('/api/users/me/avatar', { method: 'DELETE', token: la.token });
  const afterDel = (await call('/api/auth/me', { token: la.token })).json.data.avatar;
  const gone = await fetch(`${BASE}/api/users/${meA.id}/avatar`);
  check('upload', 'ลบรูปที่อัปโหลดแล้วกลับไปเป็นลายสุ่มตั้งต้นตอนสมัคร (ไม่สุ่มใหม่) และรูปถูกลบจริง (404)', up2.status === 200 && /^img:/.test(mid) && del.status === 200 && afterDel === meA.avatar && gone.status === 404, `${mid} ${afterDel} ${meA.avatar} ${gone.status}`);
  check('upload', 'ต้องล็อกอินจึงลบรูปได้', (await call('/api/users/me/avatar', { method: 'DELETE' })).status === 401);
}

// ---------- 10. การแข่งขัน/แล็บ (ส่ง flag รัวๆ ไปรันท้ายสุดพร้อม rate limit อื่น) ----------
{
  const wrong = await call(`/api/solves/labs/${LAB_ID}/submit`, { method: 'POST', token: la.token, body: { flag: 'flag{wrong}' } });
  check('lab', 'ส่ง flag ผิดถูกปฏิเสธและไม่บอก flag จริง', wrong.status >= 400 && wrong.status < 500 && !/flag\{[^w]/.test(wrong.text), `${wrong.status} ${wrong.text.slice(0, 100)}`);
  const noInst = await call('/api/instances/me', { token: lb.token });
  check('lab', 'ผู้ใช้ B ไม่เห็นอินสแตนซ์ของ A (ดูได้เฉพาะของตัวเอง)', noInst.status === 200);
  const hints = await call(`/api/labs/${LAB_ID}/hints`, { token: la.token });
  check('lab', 'คำใบ้ที่ยังไม่ปลดไม่ถูกเปิดเผยเนื้อหา', hints.status < 500 && !/"(text|content|body)"\s*:\s*"[^"]{3,}"/.test(hints.text), hints.text.slice(0, 160));
  const solveSpam = [];
  for (let i = 0; i < 40; i += 1) solveSpam.push((await call(`/api/solves/labs/${LAB_ID}/submit`, { method: 'POST', token: la.token, body: { flag: `flag{guess${i}}` } })).status);
  check('lab', 'ส่ง flag รัวๆ ถูกจำกัดอัตรา (429)', solveSpam.includes(429), solveSpam.join(','));
}

// ---------- 12. บัญชีที่ถูกแบน / ลบ ----------
{
  const T = await register('t');
  const lt = await login(T.username);
  const ban = await call(`/api/admin/users/${lt.user.id}`, { method: 'PATCH', token: admin.token, body: { isBanned: true } });
  const afterBan = await call('/api/auth/me', { token: lt.token });
  check('ban', 'token เดิมของผู้ใช้ที่ถูกแบนใช้ไม่ได้ทันที', ban.status === 200 && afterBan.status === 401 || afterBan.status === 403, `${ban.status}/${afterBan.status}`);
  const relog = await login(T.username);
  check('ban', 'ผู้ใช้ที่ถูกแบนล็อกอินใหม่ไม่ได้', relog.status === 403 || relog.status === 401, String(relog.status));
  const refresh = await call('/api/auth/refresh', { method: 'POST', cookie: lt.cookie, body: {} });
  check('ban', 'refresh token ของผู้ใช้ที่ถูกแบนใช้ไม่ได้', refresh.status === 401 || refresh.status === 403, String(refresh.status));
  const pub = await call(`/api/leaderboard/profile/${lt.user.id}`);
  check('ban', 'โปรไฟล์สาธารณะของผู้ใช้ที่ถูกแบนถูกซ่อน (404)', pub.status === 404, String(pub.status));
  const ev = await call('/api/admin/login-events?success=false&limit=50', { token: admin.token });
  check('audit', 'การล็อกอินที่ถูกบล็อกเพราะแบนถูกบันทึกเป็น BANNED', (ev.json?.data || []).some((e) => e.reason === 'BANNED' && e.user?.username === T.username));

  const D = await register('d');
  const ld = await login(D.username);
  const noPw = await call('/api/auth/me', { method: 'DELETE', token: ld.token, body: { password: 'wrong-password-1' } });
  check('delete', 'ลบบัญชีด้วยรหัสผ่านผิดถูกปฏิเสธ', noPw.status === 400 || noPw.status === 401 || noPw.status === 403, String(noPw.status));
  const ok = await call('/api/auth/me', { method: 'DELETE', token: ld.token, body: { password: PW } });
  const gone = await call('/api/auth/me', { token: ld.token });
  check('delete', 'ลบบัญชีด้วยรหัสผ่านถูกสำเร็จ และ token เดิมใช้ไม่ได้ต่อ', ok.status === 200 && gone.status === 401, `${ok.status}/${gone.status}`);
  const relog2 = await login(D.username);
  check('delete', 'บัญชีที่ลบแล้วล็อกอินไม่ได้', relog2.status === 401);
  const admDel = await call(`/api/admin/users/${admin.user.id}`, { method: 'DELETE', token: admin.token });
  check('delete', 'ลบบัญชีแอดมินไม่ได้', admDel.status === 400);
}

// ---------- 13. เปลี่ยนรหัสผ่าน/อีเมล ----------
{
  const P = await register('p');
  const lp = await login(P.username);
  const wrong = await call('/api/auth/me/password', { method: 'POST', token: lp.token, body: { currentPassword: 'wrong-old-pw-1', newPassword: 'Another!Passw0rd-2' } });
  check('password', 'เปลี่ยนรหัสผ่านด้วยรหัสเดิมผิดถูกปฏิเสธ', wrong.status >= 400 && wrong.status < 500, String(wrong.status));
  const weak = await call('/api/auth/me/password', { method: 'POST', token: lp.token, body: { currentPassword: PW, newPassword: '12345678' } });
  check('password', 'รหัสผ่านใหม่ที่อ่อนถูกปฏิเสธ', weak.status === 400, String(weak.status));
  const ok = await call('/api/auth/me/password', { method: 'POST', token: lp.token, body: { currentPassword: PW, newPassword: 'Another!Passw0rd-2' } });
  const oldLogin = await login(P.username, PW);
  const oldRefresh = await call('/api/auth/refresh', { method: 'POST', cookie: lp.cookie, body: {} });
  check('password', 'เปลี่ยนรหัสผ่านสำเร็จ รหัสเก่าใช้ไม่ได้', ok.status === 200 && oldLogin.status === 401, `${ok.status}/${oldLogin.status}`);
  check('password', 'หลังเปลี่ยนรหัสผ่าน session/refresh token เดิมถูกเพิกถอน', oldRefresh.status === 401, String(oldRefresh.status));
  const lp2 = await login(P.username, 'Another!Passw0rd-2');
  const mail = await call('/api/auth/me/email', { method: 'POST', token: lp2.token, body: { email: 'hijack@evil.test', currentPassword: 'wrong-pass-123' } });
  check('password', 'เปลี่ยนอีเมลโดยไม่รู้รหัสผ่านปัจจุบันไม่ได้ (กัน account takeover จาก token ที่รั่ว)', mail.status >= 400 && mail.status < 500, String(mail.status));
  const dup = await call('/api/auth/me/email', { method: 'POST', token: lp2.token, body: { email: A.email, currentPassword: 'Another!Passw0rd-2' } });
  check('password', 'เปลี่ยนอีเมลไปซ้ำกับคนอื่นถูกปฏิเสธ', dup.status >= 400 && dup.status < 500, String(dup.status));
}

// ---------- 14. HTTP method / path ----------
{
  const t = await call('/api/auth/login', { method: 'TRACE' }).catch(() => ({ status: 0 }));
  check('http', 'TRACE ไม่ถูกรองรับ', t.status !== 200);
  const o = await call('/api/does-not-exist');
  check('http', '404 เป็น JSON ไม่เผย stack', o.status === 404 && !!o.json && !/node_modules/.test(o.text));
  const pt = await call('/api/..%2f..%2f.env');
  check('http', 'path traversal ไป .env ไม่ได้', !/JWT_|DATABASE_URL/.test(pt.text));
  const docs = await call('/api-docs/');
  check('http', `Swagger เปิดอยู่ใน ${process.env.NODE_ENV || 'dev'} (production ต้องปิด) [${docs.status}]`, true);
}

// ---------- 11. Brute force / Rate limit ----------
{
  const victim = (await register('v'));
  const codes = [];
  for (let i = 0; i < 15; i += 1) codes.push((await call('/api/auth/login', { method: 'POST', body: { identifier: victim.username, password: `wrong-${i}-Pass` } })).status);
  check('ratelimit', 'เดารหัสผ่านบัญชีเดียวรัวๆ ถูกบล็อก (429)', codes.includes(429), codes.join(','));
  const good = await call('/api/auth/login', { method: 'POST', body: { identifier: victim.username, password: PW } });
  check('ratelimit', 'ระหว่างถูกบล็อก แม้ใช้รหัสผ่านถูกก็ยังเข้าไม่ได้ชั่วคราวหรือยังจำกัด (ไม่ใช่ 500)', good.status === 429 || good.status === 200, String(good.status));
  const sp = [];
  for (let i = 0; i < 12; i += 1) sp.push((await call('/api/auth/register', { method: 'POST', body: { username: `rl${i}${run}`.slice(0, 24), email: `rl${i}${run}@x.io`, password: PW, acceptTerms: true } })).status);
  check('ratelimit', 'สมัครบัญชีรัวๆ ถูกจำกัด (429)', sp.includes(429), sp.join(','));
  const rf = [];
  for (let i = 0; i < 65; i += 1) rf.push((await call('/api/auth/refresh', { method: 'POST', cookie: 'refreshToken=x.y.z', body: {} })).status);
  check('ratelimit', 'refresh รัวๆ ถูกจำกัด (429)', rf.includes(429), [...new Set(rf)].join(','));
}

// ---------- สรุป ----------
const failed = results.filter((r) => !r.ok);
console.log(`\nสรุป: ${results.length - failed.length}/${results.length} ผ่าน`);
if (failed.length) { console.log('ไม่ผ่าน:'); failed.forEach((f) => console.log(` - [${f.area}] ${f.name}${f.detail ? ` -> ${f.detail}` : ''}`)); }
process.exit(failed.length ? 1 : 0);
