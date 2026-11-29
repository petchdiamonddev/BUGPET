import dotenv from "dotenv";
import pg from "pg";

dotenv.config();

const { Pool } = pg;

const buildConnectionConfig = () => {
  const connStr = process.env.DATABASE_URL || process.env.DB_URL;
  if (connStr) {
    return {
      connectionString: connStr,
      ...(process.env.DB_SSL === "true" && { ssl: { rejectUnauthorized: false } }),
    };
  }
  return {
    user: process.env.PROD_DB_USERNAME || process.env.DEV_DB_USERNAME || "lab",
    password: process.env.PROD_DB_PASSWORD || process.env.DEV_DB_PASSWORD || "lab",
    database: process.env.PROD_DB_NAME || process.env.DEV_DB_NAME || "lab",
    host: process.env.PROD_DB_HOSTNAME || process.env.DEV_DB_HOSTNAME || "127.0.0.1",
    port: Number(process.env.PROD_DB_PORT || process.env.DEV_DB_PORT || 5432),
  };
};

export const pool = new Pool(buildConnectionConfig());
