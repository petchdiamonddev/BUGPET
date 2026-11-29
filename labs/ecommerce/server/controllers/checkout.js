import { pool } from "../models/index.js";
import lab from "../config/lab.js";

const LAB_FLAG = process.env.LAB_FLAG || "FLAG{dev-ecommerce-flag}";

// Checkout items from req.body.items or user's cart
export const checkout = async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "กรุณาเข้าสู่ระบบก่อนใช้งาน" });
  }

  const user_id = req.user.id;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const userRes = await client.query("SELECT id, balance FROM users WHERE id = $1 FOR UPDATE", [
      user_id,
    ]);
    const userBalance = Number(userRes.rows[0]?.balance ?? 0);

    let items = [];
    if (Array.isArray(req.body?.items) && req.body.items.length > 0) {
      for (const reqItem of req.body.items) {
        const prodRes = await client.query(
          "SELECT id, name, price FROM products WHERE id = $1",
          [reqItem.product_id],
        );
        const prod = prodRes.rows[0];
        if (!prod) {
          await client.query("ROLLBACK");
          return res.status(404).json({ message: `ไม่พบสินค้าหมายเลข ${reqItem.product_id}` });
        }

        const qty = Number(reqItem.quantity ?? 1);
        if (!Number.isInteger(qty) || qty <= 0) {
          await client.query("ROLLBACK");
          return res.status(400).json({ message: "จำนวนสินค้าไม่ถูกต้อง" });
        }

        // ช่องโหว่ Price Tampering: เชื่อ unit_price จาก client ถ้าเปิด slot checkout=price_tampering
        const unitPrice =
          lab.is("checkout", "price_tampering") && reqItem.unit_price !== undefined
            ? Number(reqItem.unit_price)
            : Number(prod.price);

        if (Number.isNaN(unitPrice) || unitPrice < 0) {
          await client.query("ROLLBACK");
          return res.status(400).json({ message: "ราคาสินค้าไม่ถูกต้อง" });
        }

        items.push({
          product_id: prod.id,
          name: prod.name,
          quantity: qty,
          unit_price: unitPrice,
          total_price: qty * unitPrice,
        });
      }
    } else {
      const { rows: cartItems } = await client.query(
        `SELECT c.product_id, p.name, c.quantity, p.price AS unit_price, (c.quantity * p.price) AS total_price
         FROM cart AS c
         JOIN products AS p ON c.product_id = p.id
         WHERE c.user_id = $1`,
        [user_id],
      );
      items = cartItems.map((i) => ({
        ...i,
        unit_price: Number(i.unit_price),
        total_price: Number(i.total_price),
      }));
    }

    if (items.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "ตะกร้าสินค้าว่างเปล่า" });
    }

    const totalAmount = items.reduce((acc, item) => acc + item.total_price, 0);
    if (totalAmount > userBalance) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "ยอดเงินคงเหลือไม่เพียงพอ",
        balance: userBalance,
        required: totalAmount,
      });
    }

    await client.query("UPDATE users SET balance = balance - $1 WHERE id = $2", [
      totalAmount,
      user_id,
    ]);

    const boughtVip = items.some((i) => i.name === "VIP Vault Key");
    const shippingNote = boughtVip
      ? `VIP Vault Unlocked — ${LAB_FLAG}`
      : "Standard shipping";

    const { rows: orderRow } = await client.query(
      `INSERT INTO orders (user_id, total_amount, status, shipping_note)
       VALUES ($1, $2, 'completed', $3)
       RETURNING id`,
      [user_id, totalAmount, shippingNote],
    );
    const orderId = orderRow[0].id;

    for (const item of items) {
      await client.query(
        `INSERT INTO orderitems (order_id, product_id, quantity, unit_price)
         VALUES ($1, $2, $3, $4)`,
        [orderId, item.product_id, item.quantity, item.unit_price],
      );
    }

    await client.query(
      `INSERT INTO checkouts (order_id, amount, status, method)
       VALUES ($1, $2, 'paid', 'wallet')`,
      [orderId, totalAmount],
    );

    await client.query("DELETE FROM cart WHERE user_id = $1", [user_id]);
    await client.query("COMMIT");

    res.status(200).json({
      message: "สั่งซื้อสำเร็จ!",
      orderId,
      totalAmount,
      ...(boughtVip && { rewardFlag: LAB_FLAG }),
    });
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการสั่งซื้อ", error: error.message });
  } finally {
    client.release();
  }
};
