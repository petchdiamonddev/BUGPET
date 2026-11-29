import { Pool } from "pg";
import fs from "fs";
import path from "path";
import os from "os";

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

export const pool = new Pool(buildConfig());

export const LAB_FLAG = process.env.LAB_FLAG || "FLAG{dev-todo-flag}";
export const WORK_DIR = path.join(os.tmpdir(), "petbug-todo-lab");
export const EXPORT_DIR = path.join(WORK_DIR, "exports");
export const FLAG_FILE = path.join(WORK_DIR, "flag.txt");

export async function initAndSeed() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS todos (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      completed BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  const { rows } = await pool.query("SELECT COUNT(*)::int AS cnt FROM todos");
  if (rows[0].cnt === 0) {
    await pool.query(
      `INSERT INTO todos (title, completed) VALUES
        ('Review security headers', true),
        ('Audit internal endpoints', false),
        ('Rotate production keys', false)`,
    );
  }

  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(EXPORT_DIR, "sample.txt"),
    "PETBUG Todo Export Sample\n- Review security headers\n",
    "utf8",
  );
  fs.writeFileSync(FLAG_FILE, `${LAB_FLAG}\n`, "utf8");
}
