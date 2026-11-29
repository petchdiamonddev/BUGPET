// ทดสอบว่าแต่ละ slot เปิด = เจาะได้, ปิด = เจาะไม่ได้ (ต้องมี Postgres)
const { test, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");

const FLAG = "FLAG{test-petbank-flag-999}";
const servers = [];

const start = async (port, config) => {
  const proc = spawn("node", ["src/index.js"], {
    cwd: __dirname + "/..",
    env: {
      ...process.env,
      PORT: String(port),
      LAB_CONFIG: config,
      LAB_FLAG: FLAG,
      JWT_KEY: "test-petbank-jwt-secret-0123456789",
    },
    stdio: "ignore",
  });
  servers.push(proc);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/`);
      if (r.ok) return base;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("server ไม่ขึ้น");
};

const call = async (base, method, path, { cookie, body, headers } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie && { cookie }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie");
  return {
    status: res.status,
    cookie: setCookie ? setCookie.split(";")[0] : cookie,
    json: await res.json().catch(() => ({})),
  };
};

let seq = 0;
const register = async (base) => {
  const email = `u${Date.now()}${seq++}@petbank.lab`;
  const r = await call(base, "POST", "/api/auth/register", {
    body: { full_name: "ผู้ทดสอบ", email, password: "Passw0rd!" },
  });
  assert.equal(r.status, 201);
  return r.cookie;
};

after(() => servers.forEach((s) => s.kill()));

for (const [variant, exploitable] of [["race_condition", true], ["secure", false]]) {
  test(`voucher = ${variant}`, async () => {
    const base = await start(3401 + (exploitable ? 0 : 1), `voucher=${variant}`);
    const cookie = await register(base);
    await Promise.all([
      call(base, "POST", "/api/voucher/redeem", { cookie, body: { code: "WELCOME1500" } }),
      call(base, "POST", "/api/voucher/redeem", { cookie, body: { code: "WELCOME1500" } }),
      call(base, "POST", "/api/voucher/redeem", { cookie, body: { code: "WELCOME1500" } }),
    ]);
    const vault = await call(base, "POST", "/api/vault/unlock", { cookie });
    const unlocked = vault.status === 200 && vault.json.flag === FLAG;
    assert.equal(unlocked, exploitable);
  });
}

for (const [variant, exploitable] of [["idor", true], ["secure", false]]) {
  test(`statement = ${variant}`, async () => {
    const base = await start(3403 + (exploitable ? 0 : 1), `statement=${variant}`);
    const cookie = await register(base);
    const r = await call(base, "GET", "/api/transactions/1", { cookie });
    const leaked = r.status === 200 && JSON.stringify(r.json).includes(FLAG);
    assert.equal(leaked, exploitable);
    if (!exploitable) assert.equal(r.status, 403);
  });
}

for (const [variant, exploitable] of [["csrf", true], ["secure", false]]) {
  test(`transfer_csrf = ${variant}`, async () => {
    const base = await start(3405 + (exploitable ? 0 : 1), `transfer_csrf=${variant}`);
    const cookie = await register(base);
    const r = await call(base, "POST", "/api/transfer", {
      cookie,
      body: { toAccount: "100-000-0001", amount: 10, memo: "csrf test" },
    });
    assert.equal(r.status === 200, exploitable);
    if (!exploitable) assert.equal(r.status, 403);
  });
}

for (const [variant, exploitable] of [["weak_otp", true], ["secure", false]]) {
  test(`otp = ${variant}`, async () => {
    const base = await start(3407 + (exploitable ? 0 : 1), `otp=${variant}`);
    for (let i = 0; i < 4; i++) {
      await call(base, "POST", "/api/auth/verify-otp", {
        body: { email: "admin@petbank.lab", otp: "9999" },
      });
    }
    const r = await call(base, "POST", "/api/auth/verify-otp", {
      body: { email: "admin@petbank.lab", otp: "0042" },
    });
    const leaked = r.status === 200 && r.json.flag === FLAG;
    assert.equal(leaked, exploitable);
    if (!exploitable) assert.equal(r.status, 429);
  });
}
