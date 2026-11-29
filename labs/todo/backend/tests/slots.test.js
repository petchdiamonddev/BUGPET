// ทดสอบว่าแต่ละ slot เปิด = เจาะได้, ปิด = เจาะไม่ได้ (ต้องมี Postgres)
const { test, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const path = require("node:path");
const os = require("node:os");

const FLAG = "FLAG{test-todo-flag-789}";
const servers = [];

const start = async (port, config) => {
  const proc = spawn("node", ["dist/index.js"], {
    cwd: __dirname + "/..",
    env: {
      ...process.env,
      PORT: String(port),
      LAB_CONFIG: config,
      LAB_FLAG: FLAG,
    },
    stdio: "ignore",
  });
  servers.push(proc);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/todos`);
      if (r.ok) return base;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("server ไม่ขึ้น");
};

const call = async (base, method, urlPath, body) => {
  const res = await fetch(base + urlPath, {
    method,
    headers: { "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, text, json };
};

after(() => servers.forEach((s) => s.kill()));

const flagFile = path.join(os.tmpdir(), "petbug-todo-lab", "flag.txt");
const cmdPayload =
  process.platform === "win32"
    ? `127.0.0.1 & type "${flagFile}"`
    : `127.0.0.1; cat "${flagFile}"`;

for (const [variant, exploitable] of [["cmd_injection", true], ["secure", false]]) {
  test(`diagnostics = ${variant}`, async () => {
    const base = await start(3301 + (exploitable ? 0 : 1), `diagnostics=${variant}`);
    const r = await call(base, "POST", "/api/todos/ping", { host: cmdPayload });
    const leaked = r.text.includes(FLAG);
    assert.equal(leaked, exploitable);
    if (!exploitable) assert.equal(r.status, 400);
  });
}

for (const [variant, exploitable] of [["ssrf", true], ["secure", false]]) {
  test(`link_preview = ${variant}`, async () => {
    const port = 3303 + (exploitable ? 0 : 1);
    const base = await start(port, `link_preview=${variant}`);
    const r = await call(base, "POST", "/api/todos/fetch-title", {
      url: `http://127.0.0.1:${port}/internal/flag`,
    });
    const leaked = r.status === 200 && r.text.includes(FLAG);
    assert.equal(leaked, exploitable);
    if (!exploitable) assert.equal(r.status, 403);
  });
}

for (const [variant, exploitable] of [["path_traversal", true], ["secure", false]]) {
  test(`export = ${variant}`, async () => {
    const base = await start(3305 + (exploitable ? 0 : 1), `export=${variant}`);
    const r = await call(base, "GET", "/api/todos/export?file=../flag.txt");
    const leaked = r.status === 200 && r.text.includes(FLAG);
    assert.equal(leaked, exploitable);
    if (!exploitable) assert.equal(r.status, 403);
    const ok = await call(base, "GET", "/api/todos/export?file=sample.txt");
    assert.equal(ok.status, 200);
  });
}

for (const [variant, exploitable] of [["ssti", true], ["secure", false]]) {
  test(`template = ${variant}`, async () => {
    const base = await start(3307 + (exploitable ? 0 : 1), `template=${variant}`);
    const r = await call(base, "POST", "/api/todos/render", {
      template: "Total={{count}} Flag=${env.LAB_FLAG}",
    });
    const leaked = r.status === 200 && r.text.includes(FLAG);
    assert.equal(leaked, exploitable);
  });
}
