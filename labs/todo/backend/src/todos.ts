import { Router } from "express";
import { exec, execFile } from "child_process";
import fs from "fs";
import path from "path";
import { pool, EXPORT_DIR, LAB_FLAG } from "./db";
import lab from "./lab";

const todos = Router();

const isPrivateOrLoopback = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) return true;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
};

// CRUD endpoints
todos.get("/", async (_req, res) => {
  const { rows } = await pool.query("SELECT id, title, completed FROM todos ORDER BY id ASC");
  res.json(rows);
});

todos.post("/", async (req, res) => {
  const title = req.body?.title;
  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ error: "Invalid todo data" });
  }
  const { rows } = await pool.query(
    "INSERT INTO todos (title, completed) VALUES ($1, false) RETURNING id, title, completed",
    [title.trim()],
  );
  res.status(201).json(rows[0]);
});

todos.put("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const completed = Boolean(req.body?.completed);
  const { rows } = await pool.query(
    "UPDATE todos SET completed = $1 WHERE id = $2 RETURNING id, title, completed",
    [completed, id],
  );
  if (!rows[0]) return res.status(404).json({ error: "Not found" });
  res.json(rows[0]);
});

todos.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { rowCount } = await pool.query("DELETE FROM todos WHERE id = $1", [id]);
  if (!rowCount) return res.status(404).json({ error: "Not found" });
  res.status(204).end();
});

// Slot 1: diagnostics (OS Command Injection)
todos.post("/ping", (req, res) => {
  const host = String(req.body?.host || "").trim();
  if (!host) return res.status(400).json({ error: "host is required" });

  if (lab.is("diagnostics", "cmd_injection")) {
    const cmd = process.platform === "win32" ? `ping -n 1 ${host}` : `ping -c 1 ${host}`;
    return exec(cmd, { timeout: 5000 }, (err, stdout, stderr) => {
      res.json({ ok: !err, output: stdout || stderr || err?.message || "" });
    });
  }

  if (!/^[a-zA-Z0-9.-]{1,64}$/.test(host)) {
    return res.status(400).json({ error: "Invalid hostname" });
  }
  const args = process.platform === "win32" ? ["-n", "1", host] : ["-c", "1", host];
  execFile("ping", args, { timeout: 5000 }, (err, stdout, stderr) => {
    res.json({ ok: !err, output: stdout || stderr || err?.message || "" });
  });
});

// Slot 2: link_preview (SSRF)
todos.post("/fetch-title", async (req, res) => {
  const url = String(req.body?.url || "").trim();
  if (!url) return res.status(400).json({ error: "url is required" });

  if (!lab.is("link_preview", "ssrf") && isPrivateOrLoopback(url)) {
    return res.status(403).json({ error: "Blocked private or invalid URL" });
  }

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const body = await response.text();
    const match = body.match(/<title>([^<]*)<\/title>/i);
    res.json({
      status: response.status,
      title: match ? match[1] : null,
      preview: body.slice(0, 500),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Fetch failed";
    res.status(502).json({ error: msg });
  }
});

// Slot 3: export (Path Traversal)
todos.get("/export", (req, res) => {
  const file = String(req.query.file || "sample.txt");

  if (lab.is("export", "path_traversal")) {
    const unsafePath = path.join(EXPORT_DIR, file);
    if (!fs.existsSync(unsafePath)) {
      return res.status(404).json({ error: "File not found" });
    }
    return res.type("text/plain").send(fs.readFileSync(unsafePath, "utf8"));
  }

  const base = path.resolve(EXPORT_DIR);
  const resolved = path.resolve(base, file);
  if (!resolved.startsWith(base + path.sep)) {
    return res.status(403).json({ error: "Forbidden path" });
  }
  if (!fs.existsSync(resolved)) {
    return res.status(404).json({ error: "File not found" });
  }
  return res.type("text/plain").send(fs.readFileSync(resolved, "utf8"));
});

// Slot 4: template (SSTI)
todos.post("/render", async (req, res) => {
  const template = String(req.body?.template || "");
  if (!template) return res.status(400).json({ error: "template is required" });

  const { rows } = await pool.query("SELECT COUNT(*)::int AS cnt FROM todos");
  const count = rows[0].cnt;

  if (lab.is("template", "ssti")) {
    try {
      const fn = new Function("count", "app", "env", `return \`${template}\`;`);
      const rendered = String(fn(count, "TodoLab", { ...process.env, LAB_FLAG }));
      return res.json({ rendered });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Render error";
      return res.status(400).json({ error: msg });
    }
  }

  const safeRendered = template
    .replaceAll("{{count}}", String(count))
    .replaceAll("{{app}}", "TodoLab")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return res.json({ rendered: safeRendered });
});

export default todos;
