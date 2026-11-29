# Conduit Lab (แม่แบบแล็บ)

เว็บบล็อกจริงที่เลือกได้ว่าจะให้ "จุดไหน" มีช่องโหว่ ใช้เป็น Template ของแพลตฟอร์ม BUGPET
ดัดแปลงจาก [TonyMckes/conduit-realworld-example-app](https://github.com/TonyMckes/conduit-realworld-example-app) (MIT, โปรเจกต์ RealWorld) ดู `LICENSE`

## หลักการ
แต่ละฟีเจอร์เป็น **slot** ที่มี 2 แบบ: `secure` (ปลอดภัย) กับตัวช่องโหว่ เลือกด้วย env `LAB_CONFIG`
slot ที่ไม่ระบุ = secure จึงเปิดทีละช่องโหว่หรือหลายช่องพร้อมกันก็ได้ และไม่มีค่า config ส่งไปฝั่ง client

| slot | variant | ช่องโหว่ | เป้าหมาย (หา flag) |
|---|---|---|---|
| `search` | `sqli` | SQL Injection (UNION) ที่ `GET /api/articles/search?q=` | ดึงตาราง `Secrets` |
| `article_access` | `idor` | แก้/ลบบทความและคอมเมนต์ของคนอื่นได้ | `PUT /api/articles/q4-roadmap-draft` อ่านแบบร่างของ admin |
| `profile_update` | `mass_assignment` | `PUT /api/user` รับ field `role` | เป็น admin แล้วเรียก `/api/admin/secret` |
| `jwt` | `weak_secret` | เซ็น JWT ด้วย secret เดาง่าย | ปลอม token ของ admin แล้วเรียก `/api/admin/secret` |

เพิ่มช่องโหว่ใหม่: เพิ่ม slot ใน `backend/lab.manifest.json` แล้วเช็ก `lab.is("slot", "variant")` ในโค้ดจุดนั้น

## ตัวแปร env
- `LAB_CONFIG` เช่น `search=sqli,jwt=weak_secret` หรือ `{"search":"sqli"}` (ค่าผิดจะไม่ยอมสตาร์ท)
- `LAB_FLAG` flag ต่อ instance (seed ลงตาราง `Secrets` และแบบร่างของ admin)
- `JWT_KEY` คีย์ของ variant secure
- `PROD_DB_*` ข้อมูล Postgres (ดู `backend/.env.example`)

## รัน
```bash
docker compose -f docker-compose.example.yml up --build
# เปิด http://localhost:3001
```
ตอนสตาร์ท จะ sync ตารางและ seed ข้อมูลตัวอย่างให้เอง (ทำซ้ำได้) รหัสผ่านของ admin/alice/bob เป็นค่าสุ่ม

## ทดสอบ
ต้องมี Postgres ตั้ง `DEV_DB_*` แล้วรัน
```bash
cd backend && node --test tests/slots.test.js
```
ทดสอบทุก slot ทั้งกรณีเปิด (เจาะได้) และปิด (เจาะไม่ได้)

## ข้อควรระวัง
- ห้ามรันบนเครื่องเดียวกับฐานข้อมูลจริงของแพลตฟอร์ม ใช้เครือข่ายแยกและจำกัดทรัพยากร (ดู compose ตัวอย่าง)
- ช่องโหว่ถูกใส่ไว้โดยตั้งใจ ห้ามนำไปใช้เป็นระบบจริง

## สิ่งที่แก้จากต้นฉบับ
login ไม่บอกว่าอีเมลมีอยู่จริง, token มีวันหมดอายุ/ล็อก HS256, แก้บั๊กรหัสผ่านถูกเขียนทับ, `PUT /api/user` รับเฉพาะ field ที่อนุญาต, กัน null user ใน middleware, เพิ่ม `role`/`isPrivate`/`Secret`, เพิ่มระบบ slot และ seed
