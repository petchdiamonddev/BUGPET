import { pool } from "../models/index.js";
import lab from "../config/lab.js";

// Retrieving orders for user
const getOrders = async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "กรุณาเข้าสู่ระบบก่อนใช้งาน" });
  }

  const user_id = req.user.id;
  try {
    const { rows } = await pool.query("SELECT * FROM orders WHERE user_id = $1 ORDER BY id DESC", [
      user_id,
    ]);
    res.status(200).json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการดึงรายการคำสั่งซื้อ", error: error.message });
  }
};

// Retrieving order details + shipping_note (IDOR slot)
const getOrderDetails = async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "กรุณาเข้าสู่ระบบก่อนใช้งาน" });
  }

  const order_id = parseInt(req.params.order_id, 10);
  if (Number.isNaN(order_id)) {
    return res.status(400).json({ message: "รหัสคำสั่งซื้อไม่ถูกต้อง" });
  }

  try {
    const orderRes = await pool.query("SELECT * FROM orders WHERE id = $1", [order_id]);
    const order = orderRes.rows[0];
    if (!order) {
      return res.status(404).json({ message: "ไม่พบคำสั่งซื้อนี้" });
    }

    if (!lab.is("order_access", "idor") && order.user_id !== req.user.id) {
      return res.status(403).json({ message: "ปฏิเสธการเข้าถึง: ไม่ใช่คำสั่งซื้อของคุณ" });
    }

    const query = `
      SELECT
        o.order_id,
        p.name,
        o.quantity,
        o.unit_price,
        (o.quantity * o.unit_price) AS total_price
      FROM orderitems AS o
      JOIN products AS p ON o.product_id = p.id
      WHERE o.order_id = $1
    `;
    const { rows } = await pool.query(query, [order_id]);
    res.status(200).json({ order, data: rows });
  } catch (error) {
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการดึงรายละเอียดคำสั่งซื้อ", error: error.message });
  }
};

export { getOrders, getOrderDetails };
