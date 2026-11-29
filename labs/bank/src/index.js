require("dotenv").config();
const express = require("express");
const cookieParser = require("cookie-parser");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const path = require("path");
const { pool, initAndSeed, LAB_FLAG } = require("./db");
const lab = require("./lab");

const PORT = Number(process.env.PORT || 3001);
const JWT_KEY = process.env.JWT_KEY || "dev-petbank-jwt-secret-change-me";

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const requireAuth = async (req, res, next) => {
  const token =
    req.cookies?.petbank_token ||
    (req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : null);
  if (!token) {
    return res.status(401).json({ error: "กรุณาเข้าสู่ระบบก่อนใช้งาน" });
  }
  try {
    const payload = jwt.verify(token, JWT_KEY, { algorithms: ["HS256"] });
    const { rows } = await pool.query(
      "SELECT id, full_name, email, account_no, role, balance FROM users WHERE id = $1",
      [payload.id],
    );
    if (!rows[0]) return res.status(401).json({ error: "ไม่พบบัญชีผู้ใช้" });
    req.user = rows[0];
    next();
  } catch {
    return res.status(401).json({ error: "โทเคนไม่ถูกต้องหรือหมดอายุ" });
  }
};

// สมัครสมาชิก
app.post("/api/auth/register", async (req, res) => {
  const { full_name, email, password } = req.body || {};
  if (!full_name || !email || !password || String(password).length < 6) {
    return res.status(400).json({ error: "กรุณากรอกชื่อ อีเมล และรหัสผ่านอย่างน้อย 6 ตัวอักษร" });
  }
  try {
    const hash = await bcrypt.hash(String(password), 10);
    const accNo = `100-${crypto.randomInt(100, 999)}-${crypto.randomInt(1000, 9999)}`;
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, email, account_no, password_hash, role, balance)
       VALUES ($1, $2, $3, $4, 'customer', 1000.00)
       RETURNING id, full_name, email, account_no, role, balance`,
      [String(full_name).trim(), String(email).trim().toLowerCase(), accNo, hash],
    );
    const user = rows[0];
    const token = jwt.sign({ id: user.id, role: user.role }, JWT_KEY, { expiresIn: "2h" });
    res.cookie("petbank_token", token, { httpOnly: true, sameSite: "lax" });
    res.status(201).json({ message: "สมัครสมาชิกสำเร็จ", user, token });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(400).json({ error: "อีเมลนี้ถูกใช้งานแล้ว" });
    }
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการสมัครสมาชิก" });
  }
});

// เข้าสู่ระบบ
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "กรุณากรอกอีเมลและรหัสผ่าน" });
  }
  const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [
    String(email).trim().toLowerCase(),
  ]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
    return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
  }
  const token = jwt.sign({ id: user.id, role: user.role }, JWT_KEY, { expiresIn: "2h" });
  res.cookie("petbank_token", token, { httpOnly: true, sameSite: "lax" });
  res.json({
    message: "เข้าสู่ระบบสำเร็จ",
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      account_no: user.account_no,
      role: user.role,
      balance: user.balance,
    },
    token,
  });
});

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie("petbank_token");
  res.clearCookie("petbank_csrf");
  res.json({ message: "ออกจากระบบแล้ว" });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// CSRF token endpoint
app.get("/api/csrf-token", requireAuth, (req, res) => {
  const csrfToken = crypto.randomBytes(24).toString("hex");
  res.cookie("petbank_csrf", csrfToken, { httpOnly: false, sameSite: "lax" });
  res.json({ csrfToken });
});

// Slot 1: voucher (Race Condition)
app.post("/api/voucher/redeem", requireAuth, async (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase();
  if (!code) return res.status(400).json({ error: "กรุณาระบุโค้ดโบนัส" });

  if (lab.is("voucher", "race_condition")) {
    const vRes = await pool.query("SELECT id, amount, used FROM vouchers WHERE code = $1", [code]);
    const voucher = vRes.rows[0];
    if (!voucher) return res.status(404).json({ error: "ไม่พบโค้ดโบนัสนี้" });
    if (voucher.used) return res.status(400).json({ error: "โค้ดนี้ถูกใช้งานไปแล้ว" });

    // ช่องโหว่ Race Condition: ตรวจสอบแล้วค่อยอัปเดตโดยไม่ล็อกแถว
    await new Promise((r) => setTimeout(r, 80));
    await pool.query("UPDATE users SET balance = balance + $1 WHERE id = $2", [
      voucher.amount,
      req.user.id,
    ]);
    await pool.query("UPDATE vouchers SET used = true WHERE id = $1", [voucher.id]);
    const uRes = await pool.query("SELECT balance FROM users WHERE id = $1", [req.user.id]);
    return res.json({
      message: `รับโบนัส ${voucher.amount} บาทสำเร็จ`,
      balance: uRes.rows[0].balance,
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const vRes = await client.query(
      "UPDATE vouchers SET used = true WHERE code = $1 AND used = false RETURNING amount",
      [code],
    );
    if (!vRes.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "โค้ดไม่ถูกต้องหรือถูกใช้งานไปแล้ว" });
    }
    const amount = vRes.rows[0].amount;
    const uRes = await client.query(
      "UPDATE users SET balance = balance + $1 WHERE id = $2 RETURNING balance",
      [amount, req.user.id],
    );
    await client.query("COMMIT");
    return res.json({
      message: `รับโบนัส ${amount} บาทสำเร็จ`,
      balance: uRes.rows[0].balance,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "เกิดข้อผิดพลาดในการแลกโค้ด" });
  } finally {
    client.release();
  }
});

// ปลดล็อกตู้เซฟ VIP (ต้องมีเงิน >= 3000 บาท)
app.post("/api/vault/unlock", requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const uRes = await client.query("SELECT balance FROM users WHERE id = $1 FOR UPDATE", [
      req.user.id,
    ]);
    const balance = Number(uRes.rows[0].balance);
    if (balance < 3000) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "ยอดเงินไม่เพียงพอ (ต้องมีอย่างน้อย 3,000 บาท)",
        balance,
      });
    }
    await client.query("UPDATE users SET balance = balance - 3000 WHERE id = $1", [req.user.id]);
    await client.query("COMMIT");
    return res.json({ message: "ปลดล็อกตู้เซฟ VIP สำเร็จ!", flag: LAB_FLAG });
  } catch {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "เกิดข้อผิดพลาด" });
  } finally {
    client.release();
  }
});

// ดูรายการธุรกรรมของตัวเอง
app.get("/api/transactions", requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.id, t.amount, t.memo, t.created_at,
            u1.account_no AS from_account, u2.account_no AS to_account
     FROM transactions t
     JOIN users u1 ON t.from_user_id = u1.id
     JOIN users u2 ON t.to_user_id = u2.id
     WHERE t.from_user_id = $1 OR t.to_user_id = $1
     ORDER BY t.id DESC`,
    [req.user.id],
  );
  res.json({ transactions: rows });
});

// Slot 2: statement (IDOR)
app.get("/api/transactions/:id", requireAuth, async (req, res) => {
  const txId = Number(req.params.id);
  if (Number.isNaN(txId)) return res.status(400).json({ error: "รหัสรายการไม่ถูกต้อง" });

  const { rows } = await pool.query(
    `SELECT t.*, u1.account_no AS from_account, u2.account_no AS to_account
     FROM transactions t
     JOIN users u1 ON t.from_user_id = u1.id
     JOIN users u2 ON t.to_user_id = u2.id
     WHERE t.id = $1`,
    [txId],
  );
  const tx = rows[0];
  if (!tx) return res.status(404).json({ error: "ไม่พบรายการธุรกรรม" });

  if (!lab.is("statement", "idor") && tx.from_user_id !== req.user.id && tx.to_user_id !== req.user.id) {
    return res.status(403).json({ error: "คุณไม่มีสิทธิ์ดูสลิปรายการนี้" });
  }
  res.json({ transaction: tx });
});

// Slot 3: transfer_csrf (CSRF)
app.post("/api/transfer", requireAuth, async (req, res) => {
  if (!lab.is("transfer_csrf", "csrf")) {
    const headerToken = req.headers["x-csrf-token"];
    const cookieToken = req.cookies?.petbank_csrf;
    if (!headerToken || !cookieToken || headerToken !== cookieToken) {
      return res.status(403).json({ error: "ไม่พบหรือ CSRF Token ไม่ถูกต้อง" });
    }
  }

  const toAccount = String(req.body?.toAccount || "").trim();
  const amount = Number(req.body?.amount);
  const memo = String(req.body?.memo || "โอนเงิน").slice(0, 120);

  if (!toAccount || Number.isNaN(amount) || amount <= 0) {
    return res.status(400).json({ error: "กรุณาระบุเลขบัญชีปลายทางและจำนวนเงินที่ถูกต้อง" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const fromRes = await client.query("SELECT id, balance FROM users WHERE id = $1 FOR UPDATE", [
      req.user.id,
    ]);
    const toRes = await client.query("SELECT id FROM users WHERE account_no = $1", [toAccount]);
    if (!toRes.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "ไม่พบบัญชีปลายทาง" });
    }
    if (Number(fromRes.rows[0].balance) < amount) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "ยอดเงินคงเหลือไม่พอ" });
    }
    await client.query("UPDATE users SET balance = balance - $1 WHERE id = $2", [
      amount,
      req.user.id,
    ]);
    await client.query("UPDATE users SET balance = balance + $1 WHERE id = $2", [
      amount,
      toRes.rows[0].id,
    ]);
    const txRes = await client.query(
      `INSERT INTO transactions (from_user_id, to_user_id, amount, memo)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [req.user.id, toRes.rows[0].id, amount, memo],
    );
    await client.query("COMMIT");
    return res.json({ message: "โอนเงินสำเร็จ", transactionId: txRes.rows[0].id });
  } catch {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "เกิดข้อผิดพลาดในการโอนเงิน" });
  } finally {
    client.release();
  }
});

// Slot 4: otp (Weak OTP & Missing Rate Limit)
app.post("/api/auth/verify-otp", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const otp = String(req.body?.otp || "").trim();
  if (!email || !otp) {
    return res.status(400).json({ error: "กรุณาระบุอีเมลและรหัส OTP" });
  }

  const { rows } = await pool.query("SELECT id, role, otp_code, otp_attempts FROM users WHERE email = $1", [
    email,
  ]);
  const user = rows[0];
  if (!user || !user.otp_code) {
    return res.status(400).json({ error: "ไม่พบคำขอ OTP สำหรับบัญชีนี้" });
  }

  const weakMode = lab.is("otp", "weak_otp");
  if (!weakMode && user.otp_attempts >= 3) {
    return res.status(429).json({ error: "เดารหัส OTP ผิดเกินกำหนด บัญชีถูกล็อกชั่วคราว" });
  }

  if (otp !== user.otp_code) {
    await pool.query("UPDATE users SET otp_attempts = otp_attempts + 1 WHERE id = $1", [user.id]);
    return res.status(401).json({ error: "รหัส OTP ไม่ถูกต้อง" });
  }

  await pool.query("UPDATE users SET otp_attempts = 0 WHERE id = $1", [user.id]);
  const token = jwt.sign({ id: user.id, role: user.role }, JWT_KEY, { expiresIn: "2h" });
  res.json({
    message: "ยืนยัน OTP สำเร็จ!",
    token,
    ...(user.role === "admin" && { flag: LAB_FLAG }),
  });
});

app.use(express.static(path.join(__dirname, "../public")));
app.use("/api", (_req, res) => res.status(404).json({ error: "ไม่พบ API นี้" }));

(async () => {
  try {
    await initAndSeed(lab.active.otp);
    console.log(`Lab config: ${JSON.stringify(lab.active)}`);
    app.listen(PORT, () => console.log(`PetBank Lab running on port ${PORT}`));
  } catch (err) {
    console.error("Unable to start:", err);
    process.exit(1);
  }
})();
