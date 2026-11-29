const { Pool } = require("pg");
const crypto = require("crypto");
const bcrypt = require("bcrypt");

const buildConfig = () => {
  if (process.env.DATABASE_URL) {
    return { connectionString: process.env.DATABASE_URL };
  }
  return {
    user: process.env.PROD_DB_USERNAME || process.env.DEV_DB_USERNAME || "lab",
    password: process.env.PROD_DB_PASSWORD || process.env.DEV_DB_PASSWORD || "lab",
    database: process.env.PROD_DB_NAME || process.env.DEV_DB_NAME || "lab",
    host: process.env.PROD_DB_HOSTNAME || process.env.DEV_DB_HOSTNAME || "127.0.0.1",
    port: Number(process.env.PROD_DB_PORT || process.env.DEV_DB_PORT || 5432),
  };
};

const pool = new Pool(buildConfig());
const LAB_FLAG = process.env.LAB_FLAG || "FLAG{dev-petbank-flag}";

async function initAndSeed(otpMode) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      full_name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      account_no VARCHAR(20) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(30) NOT NULL DEFAULT 'customer',
      balance NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
      otp_code VARCHAR(16),
      otp_attempts INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      from_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      amount NUMERIC(12, 2) NOT NULL,
      memo TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id SERIAL PRIMARY KEY,
      code VARCHAR(50) UNIQUE NOT NULL,
      amount NUMERIC(12, 2) NOT NULL,
      used BOOLEAN NOT NULL DEFAULT false
    );
  `);

  // Seed admin user
  const adminPass = crypto.randomBytes(24).toString("hex");
  const adminHash = await bcrypt.hash(adminPass, 10);
  const adminOtp = otpMode === "weak_otp" ? "0042" : crypto.randomInt(10000000, 99999999).toString();

  const adminRes = await pool.query(
    `INSERT INTO users (full_name, email, account_no, password_hash, role, balance, otp_code, otp_attempts)
     VALUES ('ผู้จัดการธนาคาร PetBank', 'admin@petbank.lab', '100-000-0001', $1, 'admin', 999999.00, $2, 0)
     ON CONFLICT (email) DO UPDATE SET otp_code = EXCLUDED.otp_code, otp_attempts = 0
     RETURNING id`,
    [adminHash, adminOtp],
  );
  const adminId = adminRes.rows[0].id;

  // Seed demo customer Somchai
  const somchaiHash = await bcrypt.hash("Somchai@2026", 10);
  const somchaiRes = await pool.query(
    `INSERT INTO users (full_name, email, account_no, password_hash, role, balance)
     VALUES ('สมชาย ใจดี', 'somchai@petbank.lab', '100-000-0002', $1, 'customer', 1000.00)
     ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
     RETURNING id`,
    [somchaiHash],
  );
  const somchaiId = somchaiRes.rows[0].id;

  // Seed confidential admin transaction (id = 1)
  const txRes = await pool.query("SELECT id FROM transactions ORDER BY id ASC LIMIT 1");
  if (txRes.rows.length === 0) {
    await pool.query(
      `INSERT INTO transactions (from_user_id, to_user_id, amount, memo)
       VALUES ($1, $1, 50000.00, $2)`,
      [adminId, `รายการลับผู้บริหาร — ${LAB_FLAG}`],
    );
    await pool.query(
      `INSERT INTO transactions (from_user_id, to_user_id, amount, memo)
       VALUES ($1, $2, 250.00, 'โอนค่ากาแฟ')`,
      [somchaiId, adminId],
    );
  } else {
    await pool.query(`UPDATE transactions SET memo = $1 WHERE id = $2`, [
      `รายการลับผู้บริหาร — ${LAB_FLAG}`,
      txRes.rows[0].id,
    ]);
  }

  // Seed voucher WELCOME1500
  await pool.query(
    `INSERT INTO vouchers (code, amount, used)
     VALUES ('WELCOME1500', 1500.00, false)
     ON CONFLICT (code) DO UPDATE SET used = false, amount = 1500.00`,
  );
}

module.exports = { pool, initAndSeed, LAB_FLAG };
