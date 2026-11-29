# E-Commerce Lab

ร้านค้าออนไลน์จริงที่เลือกได้ว่าจะให้ "จุดไหน" มีช่องโหว่ ใช้เป็น Template ของแพลตฟอร์ม BUGPET
ดัดแปลงจาก [Medo-ID/ecommerce-app](https://github.com/Medo-ID/ecommerce-app) (MIT) ดู `LICENSE`

## หลักการ
แต่ละฟีเจอร์เป็น **slot** ที่มี 2 แบบ: `secure` (ปลอดภัย) กับตัวช่องโหว่ เลือกด้วย env `LAB_CONFIG`
slot ที่ไม่ระบุ = secure จึงเปิดทีละช่องโหว่หรือหลายช่องพร้อมกันก็ได้ และไม่มีค่า config ส่งไปฝั่ง client

| slot | variant | ช่องโหว่ | เป้าหมาย (หา flag) |
|---|---|---|---|
| `product_search` | `sqli` | SQL Injection (UNION) ที่ `GET /api/products?search=` | ดึงตาราง `secrets` |
| `order_access` | `idor` | ดูคำสั่งซื้อคนอื่นได้ ที่ `GET /api/orders/:id` | อ่าน `shipping_note` ของคำสั่งซื้อ admin (`id=1`) |
| `checkout` | `price_tampering` | แก้ราคา `unit_price` ฝั่ง client ตอน `POST /api/orders/checkout` | ซื้อ `VIP Vault Key` ในราคา `0` เพื่อรับ `rewardFlag` |
| `reviews` | `stored_xss` | รีวิวสินค้าไม่ escape HTML ที่ `POST /api/products/:id/reviews` | ฝัง XSS payload แล้วเรียก `/api/products/:id/reviews/admin-preview` |

## ตัวแปร env
- `LAB_CONFIG` เช่น `product_search=sqli,checkout=price_tampering` หรือ `{"product_search":"sqli"}` (ค่าผิดจะไม่ยอมสตาร์ท)
- `LAB_FLAG` flag ต่อ instance (seed ลงตาราง `secrets`, order ของ admin, และรางวัล VIP)
- `SESSION_SECRET` คีย์สำหรับ session cookie
- `PROD_DB_*` หรือ `DATABASE_URL` ข้อมูล Postgres

## รัน
```bash
docker compose -f docker-compose.example.yml up --build
# เปิด http://localhost:3001
```
ตอนสตาร์ท จะสร้างตารางและ seed ข้อมูลตัวอย่างให้เอง (ทำซ้ำได้) รหัสผ่านของ `admin@ecommerce.lab` เป็นค่าสุ่ม

## ทดสอบ
ต้องมี Postgres ตั้ง `DEV_DB_*` หรือ `DATABASE_URL` แล้วรัน
```bash
cd server && node --test tests/slots.test.js
```
ทดสอบทุก slot ทั้งกรณีเปิด (เจาะได้) และปิด (เจาะไม่ได้)

## สิ่งที่แก้จากต้นฉบับ
ตัดการบังคับใช้ Stripe/GitHub OAuth ออกเพื่อให้รันแบบ standalone ใน Docker ได้, แก้ `models/index.js` ให้ต่อ Postgres แบบไม่บังคับ SSL, แก้ session cookie ให้ใช้กับ HTTP `localhost` ได้, เพิ่มระบบ `LAB_CONFIG` slot, `reviews`, `secrets`, `shipping_note`, และ seed อัตโนมัติตอนสตาร์ท
