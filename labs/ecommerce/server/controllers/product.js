import { pool } from "../models/index.js";
import lab from "../config/lab.js";

const LAB_FLAG = process.env.LAB_FLAG || "FLAG{dev-ecommerce-flag}";

const escapeHtml = (str) =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const hasXssPayload = (str) =>
  /<script|onerror\s*=|onload\s*=|<svg|<img[^>]+on\w+=|javascript:/i.test(str);

// Retrieving products (supports ?search= and ?q=)
const getProducts = async (req, res) => {
  const q = (req.query.search ?? req.query.q ?? "").toString();
  try {
    if (!q) {
      const query = `
        SELECT p.id, p.name, p.description, p.image, p.price, p.rating, c.name AS category_name
        FROM products AS p
        JOIN categories AS c ON p.category_id = c.id
        ORDER BY p.name
      `;
      const { rows } = await pool.query(query);
      return res.status(200).json({ data: rows });
    }

    if (lab.is("product_search", "sqli")) {
      // ช่องโหว่ SQL Injection (UNION-based)
      const unsafeQuery = `
        SELECT p.id, p.name, p.description, p.image, p.price, p.rating, c.name AS category_name
        FROM products AS p
        JOIN categories AS c ON p.category_id = c.id
        WHERE p.name ILIKE '%${q}%' OR p.description ILIKE '%${q}%'
      `;
      const { rows } = await pool.query(unsafeQuery);
      return res.status(200).json({ data: rows });
    }

    const safeQuery = `
      SELECT p.id, p.name, p.description, p.image, p.price, p.rating, c.name AS category_name
      FROM products AS p
      JOIN categories AS c ON p.category_id = c.id
      WHERE p.name ILIKE $1 OR p.description ILIKE $1
      ORDER BY p.name
    `;
    const { rows } = await pool.query(safeQuery, [`%${q}%`]);
    return res.status(200).json({ data: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error retrieving products", error: error.message });
  }
};

// Retrieving product
const getProduct = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const query = `
      SELECT p.id, p.name, p.description, p.image, p.price, p.rating, c.name AS category_name
      FROM products AS p
      JOIN categories AS c ON p.category_id = c.id
      WHERE p.id = $1
    `;
    const { rows } = await pool.query(query, [id]);
    if (!rows[0]) return res.status(404).json({ message: "Product not found" });
    res.status(200).json({ data: rows[0] });
  } catch (error) {
    res.status(404).json({ message: "Product not found with this Id", error: error.message });
  }
};

// Retrieving latest 4 products
const latestProducts = async (req, res) => {
  try {
    const query = `
      SELECT p.id, p.name, p.description, p.image, p.price, p.rating, c.name AS category_name
      FROM products AS p
      JOIN categories AS c ON p.category_id = c.id
      ORDER BY p.created_at DESC
      LIMIT 4
    `;
    const { rows } = await pool.query(query);
    res.status(200).json({ data: rows });
  } catch (error) {
    res.status(404).json({ message: "Error retrieving latest products", error: error.message });
  }
};

// Retrieving related products
const getRelatedProducts = async (req, res) => {
  let name = (req.query.name || "").toString();
  name = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
  try {
    const query = `
      SELECT p.id, p.name, p.description, p.image, p.price, p.rating, c.name AS category_name
      FROM products AS p
      JOIN categories AS c ON p.category_id = c.id
      WHERE c.name = $1
      ORDER BY p.created_at DESC
      LIMIT 4
    `;
    const { rows } = await pool.query(query, [name]);
    res.status(200).json({ data: rows });
  } catch (error) {
    res.status(404).json({ message: "Error retrieving related products", error: error.message });
  }
};

// Retrieving products by category
const getProductsByCategory = async (req, res) => {
  let name = req.query.name;
  let query;
  let queryParams = [];

  if (name && name.toLowerCase() !== "all") {
    name = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    query = `
      SELECT p.id, p.name, p.description, p.image, p.price, p.stock, p.rating, c.name AS category_name
      FROM products AS p
      JOIN categories AS c ON p.category_id = c.id
      WHERE c.name = $1
    `;
    queryParams = [name];
  } else {
    query = `
      SELECT p.id, p.name, p.description, p.image, p.price, p.stock, p.rating, c.name AS category_name
      FROM products AS p
      JOIN categories AS c ON p.category_id = c.id
      LIMIT 6
    `;
  }

  try {
    const { rows } = await pool.query(query, queryParams);
    res.status(200).json({ data: rows });
  } catch (error) {
    res.status(404).json({ message: "Category not found", error: error.message });
  }
};

// Get reviews for a product
const getProductReviews = async (req, res) => {
  const productId = parseInt(req.params.id, 10);
  try {
    const { rows } = await pool.query(
      `SELECT id, product_id, author, rating, comment, created_at
       FROM reviews WHERE product_id = $1 ORDER BY id DESC`,
      [productId],
    );
    const data = lab.is("reviews", "stored_xss")
      ? rows
      : rows.map((r) => ({ ...r, comment: escapeHtml(r.comment), author: escapeHtml(r.author) }));
    res.status(200).json({ data });
  } catch (error) {
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการดึงรีวิวสินค้า", error: error.message });
  }
};

// Create a review for a product
const createProductReview = async (req, res) => {
  const productId = parseInt(req.params.id, 10);
  const { author = "ผู้ไม่ประสงค์ออกนาม", rating = 5, comment } = req.body || {};
  if (!comment || typeof comment !== "string") {
    return res.status(400).json({ message: "กรุณาระบุความคิดเห็น" });
  }
  try {
    const userId = req.user?.id || null;
    const { rows } = await pool.query(
      `INSERT INTO reviews (product_id, user_id, author, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, product_id, author, rating, comment, created_at`,
      [productId, userId, String(author).slice(0, 100), Number(rating) || 5, comment],
    );
    const review = lab.is("reviews", "stored_xss")
      ? rows[0]
      : { ...rows[0], comment: escapeHtml(rows[0].comment), author: escapeHtml(rows[0].author) };
    res.status(201).json({ data: review });
  } catch (error) {
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกรีวิว", error: error.message });
  }
};

// Admin bot preview simulation: triggers if unescaped XSS payload is rendered
const adminPreviewReviews = async (req, res) => {
  const productId = parseInt(req.params.id, 10);
  try {
    const { rows } = await pool.query(
      `SELECT id, author, comment FROM reviews WHERE product_id = $1`,
      [productId],
    );
    const vulnerable = lab.is("reviews", "stored_xss");
    const triggered = vulnerable && rows.some((r) => hasXssPayload(r.comment));
    if (triggered) {
      return res.status(200).json({
        alertTriggered: true,
        leakedAdminSession: `admin_flag=${LAB_FLAG}`,
        flag: LAB_FLAG,
      });
    }
    return res.status(200).json({ alertTriggered: false });
  } catch (error) {
    res.status(500).json({ message: "Error previewing reviews", error: error.message });
  }
};

export {
  getProducts,
  getProduct,
  latestProducts,
  getRelatedProducts,
  getProductsByCategory,
  getProductReviews,
  createProductReview,
  adminPreviewReviews,
};
