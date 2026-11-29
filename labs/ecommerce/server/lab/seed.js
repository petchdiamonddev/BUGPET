import crypto from "crypto";
import { pool } from "../models/index.js";
import { hashPassword } from "../utils/hash.js";

const LAB_FLAG = process.env.LAB_FLAG || "FLAG{dev-ecommerce-flag}";

export async function initAndSeed() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      full_name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      hash_password BYTEA,
      salt BYTEA,
      phone_number VARCHAR(50),
      role VARCHAR(30) DEFAULT 'customer',
      balance NUMERIC(10, 2) NOT NULL DEFAULT 100.00,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      street VARCHAR(255),
      city VARCHAR(100),
      country VARCHAR(100)
    );

    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) UNIQUE NOT NULL,
      description TEXT NOT NULL,
      image VARCHAR(255),
      price NUMERIC(10, 2) NOT NULL,
      stock INTEGER NOT NULL DEFAULT 50,
      rating NUMERIC(3, 2) DEFAULT 4.8,
      category_id INTEGER REFERENCES categories(id),
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS cart (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      total_amount NUMERIC(10, 2) NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      shipping_note TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS orderitems (
      id SERIAL PRIMARY KEY,
      order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL,
      unit_price NUMERIC(10, 2) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checkouts (
      id SERIAL PRIMARY KEY,
      order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
      amount NUMERIC(10, 2) NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'paid',
      method VARCHAR(50) NOT NULL DEFAULT 'wallet',
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id SERIAL PRIMARY KEY,
      product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author VARCHAR(255) NOT NULL,
      rating INTEGER NOT NULL DEFAULT 5,
      comment TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS secrets (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) UNIQUE NOT NULL,
      value TEXT NOT NULL
    );
  `);

  // Ensure columns exist if tables were pre-created
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS balance NUMERIC(10, 2) NOT NULL DEFAULT 100.00;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(30) DEFAULT 'customer';
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_note TEXT;
  `);

  // Upsert LAB_FLAG into secrets
  await pool.query(
    `INSERT INTO secrets (name, value)
     VALUES ('flag', $1)
     ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value`,
    [LAB_FLAG],
  );

  // Seed categories
  const categoryNames = ["Chairs", "Tables", "Lighting", "VIP"];
  const categoryIds = {};
  for (const name of categoryNames) {
    const res = await pool.query(
      `INSERT INTO categories (name) VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [name],
    );
    categoryIds[name] = res.rows[0].id;
  }

  // Seed products
  const products = [
    {
      name: "Nordic Lounge Chair",
      description: "Ergonomic oak and linen lounge chair for modern studios.",
      image: "/images/chair-nordic.jpg",
      price: 49.0,
      category: "Chairs",
    },
    {
      name: "Studio Desk Lamp",
      description: "Minimalist matte-black LED desk lamp with warm dimmer.",
      image: "/images/lamp-studio.jpg",
      price: 29.0,
      category: "Lighting",
    },
    {
      name: "Minimal Oak Side Table",
      description: "Compact solid oak side table with cable channel.",
      image: "/images/table-oak.jpg",
      price: 75.0,
      category: "Tables",
    },
    {
      name: "VIP Vault Key",
      description: "Exclusive digital vault pass. Grants access to the secret flag.",
      image: "/images/vip-key.jpg",
      price: 99999.0,
      category: "VIP",
    },
  ];

  const productIds = {};
  for (const p of products) {
    const res = await pool.query(
      `INSERT INTO products (name, description, image, price, category_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (name) DO UPDATE SET price = EXCLUDED.price, description = EXCLUDED.description
       RETURNING id`,
      [p.name, p.description, p.image, p.price, categoryIds[p.category]],
    );
    productIds[p.name] = res.rows[0].id;
  }

  // Seed admin user with random password
  const adminPass = crypto.randomBytes(24).toString("hex");
  const { salt, hash } = await hashPassword(adminPass);
  const adminRes = await pool.query(
    `INSERT INTO users (full_name, email, hash_password, salt, role, balance)
     VALUES ('ผู้ดูแลระบบ PetShop', 'admin@ecommerce.lab', $1, $2, 'admin', 999999.00)
     ON CONFLICT (email) DO UPDATE SET role = 'admin', full_name = 'ผู้ดูแลระบบ PetShop'
     RETURNING id`,
    [hash, salt],
  );
  const adminId = adminRes.rows[0].id;

  // Seed demo customer
  const somchaiPass = "Somchai@2026";
  const { salt: sSalt, hash: sHash } = await hashPassword(somchaiPass);
  await pool.query(
    `INSERT INTO users (full_name, email, hash_password, salt, role, balance)
     VALUES ('สมชาย ใจดี', 'somchai@ecommerce.lab', $1, $2, 'customer', 500.00)
     ON CONFLICT (email) DO UPDATE SET balance = 500.00, full_name = 'สมชาย ใจดี'`,
    [sHash, sSalt],
  );

  // Seed admin confidential order containing LAB_FLAG in shipping_note
  const existingOrder = await pool.query(
    `SELECT id FROM orders WHERE user_id = $1 ORDER BY id ASC LIMIT 1`,
    [adminId],
  );
  if (existingOrder.rows.length === 0) {
    const ord = await pool.query(
      `INSERT INTO orders (user_id, total_amount, status, shipping_note)
       VALUES ($1, 99999.00, 'completed', $2)
       RETURNING id`,
      [adminId, `การจัดส่งพัสดุรับด่วนลับเฉพาะผู้บริหาร — ${LAB_FLAG}`],
    );
    await pool.query(
      `INSERT INTO orderitems (order_id, product_id, quantity, unit_price)
       VALUES ($1, $2, 1, 99999.00)`,
      [ord.rows[0].id, productIds["VIP Vault Key"]],
    );
  } else {
    await pool.query(
      `UPDATE orders SET shipping_note = $1 WHERE id = $2`,
      [`การจัดส่งพัสดุรับด่วนลับเฉพาะผู้บริหาร — ${LAB_FLAG}`, existingOrder.rows[0].id],
    );
  }
}
