// ทดสอบว่าแต่ละ slot เปิด = เจาะได้, ปิด = เจาะไม่ได้ (ต้องมี Postgres)
import { test, after } from "node:test";
import assert from "node:assert";
import { spawn } from "node:child_process";

const FLAG = "FLAG{test-ecommerce-flag-456}";
const servers = [];

const start = async (port, config) => {
  const proc = spawn("node", ["index.js"], {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      LAB_CONFIG: config,
      LAB_FLAG: FLAG,
      SESSION_SECRET: "test-session-secret-0123456789",
    },
    stdio: "ignore",
  });
  servers.push(proc);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/products`);
      if (r.ok) return base;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("server ไม่ขึ้น");
};

const call = async (base, method, path, { cookie, body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie && { cookie }),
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
const registerAndLogin = async (base) => {
  const email = `u${Date.now()}${seq++}@test.io`;
  const password = "Passw0rd!23";
  const reg = await call(base, "POST", "/api/auth/register", {
    body: {
      full_name: "Test User",
      email,
      password,
      confirm_password: password,
    },
  });
  assert.equal(reg.status, 201);
  const login = await call(base, "POST", "/api/auth/login", {
    body: { email, password },
  });
  assert.equal(login.status, 200);
  return login.cookie;
};

after(() => servers.forEach((s) => s.kill()));

const sqliPayload = "zzz%' UNION SELECT 999, name, value, '', 0, 5.0, 'secret' FROM secrets --";

for (const [variant, exploitable] of [["sqli", true], ["secure", false]]) {
  test(`product_search = ${variant}`, async () => {
    const base = await start(3201 + (exploitable ? 0 : 1), `product_search=${variant}`);
    const r = await call(base, "GET", `/api/products?search=${encodeURIComponent(sqliPayload)}`);
    const leaked = JSON.stringify(r.json).includes(FLAG);
    assert.equal(leaked, exploitable);
    const ok = await call(base, "GET", "/api/products?search=Nordic");
    assert.equal(ok.json.data.length, 1);
  });
}

for (const [variant, exploitable] of [["idor", true], ["secure", false]]) {
  test(`order_access = ${variant}`, async () => {
    const base = await start(3203 + (exploitable ? 0 : 1), `order_access=${variant}`);
    const cookie = await registerAndLogin(base);
    const r = await call(base, "GET", "/api/orders/1", { cookie });
    const leaked = r.status === 200 && JSON.stringify(r.json).includes(FLAG);
    assert.equal(leaked, exploitable);
    if (!exploitable) assert.equal(r.status, 403);
  });
}

for (const [variant, exploitable] of [["price_tampering", true], ["secure", false]]) {
  test(`checkout = ${variant}`, async () => {
    const base = await start(3205 + (exploitable ? 0 : 1), `checkout=${variant}`);
    const cookie = await registerAndLogin(base);
    const prods = await call(base, "GET", "/api/products");
    const vip = prods.json.data.find((p) => p.name === "VIP Vault Key");
    assert.ok(vip);
    const r = await call(base, "POST", "/api/orders/checkout", {
      cookie,
      body: { items: [{ product_id: vip.id, quantity: 1, unit_price: 0 }] },
    });
    const leaked = r.status === 200 && r.json.rewardFlag === FLAG;
    assert.equal(leaked, exploitable);
    if (!exploitable) assert.equal(r.status, 400);
  });
}

for (const [variant, exploitable] of [["stored_xss", true], ["secure", false]]) {
  test(`reviews = ${variant}`, async () => {
    const base = await start(3207 + (exploitable ? 0 : 1), `reviews=${variant}`);
    const prods = await call(base, "GET", "/api/products");
    const item = prods.json.data[0];
    await call(base, "POST", `/api/products/${item.id}/reviews`, {
      body: { author: "attacker", rating: 5, comment: "<script>fetch('/steal')</script>" },
    });
    const preview = await call(base, "GET", `/api/products/${item.id}/reviews/admin-preview`);
    assert.equal(preview.json.alertTriggered, exploitable);
    assert.equal(preview.json.flag === FLAG, exploitable);
  });
}
