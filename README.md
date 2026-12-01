# BUGPET

ระบบจำลองช่องโหว่ความปลอดภัยทางไซเบอร์

ตอนนี้มีเฉพาะฝั่ง backend (`server/`: Express + Prisma + PostgreSQL) ยังไม่มีฝั่ง React

## รันในเครื่อง

ต้องมี Node 22 ขึ้นไป และ Docker (สำหรับ PostgreSQL)

```bash
# 1) ฐานข้อมูล: ตั้งรหัสผ่านใน .env ที่ root ก่อน
cp .env.example .env
docker compose up -d

# 2) เซิร์ฟเวอร์
cd server
cp .env.example .env     # แก้ DATABASE_URL ให้ตรงรหัสผ่านข้างบน และสุ่ม JWT secret สองตัว
npm install
npm run db:deploy        # สร้างตารางจาก migration
npm run db:seed          # สร้างบัญชี admin และข้อมูลตัวอย่าง
npm run dev
```

เปิด `http://localhost:3000/api-docs` เพื่อดูเอกสาร API (production ปิดไว้ เว้นแต่ตั้ง `ENABLE_DOCS=true`)

สุ่ม JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

บัญชี admin จาก seed: username `admin` รหัสผ่านตาม `SEED_PASSWORD` ใน `.env` (ถ้าไม่ตั้งจะเป็นค่าตัวอย่างที่เห็นในไฟล์ `prisma/seed.js` ใช้เฉพาะตอนพัฒนา)

### 3) หน้าเว็บ (client)

```bash
cd client
npm install
npm run dev        # http://localhost:5173 (ส่งคำขอ /api ต่อไปที่ localhost:3000)
```

ถ้า backend อยู่พอร์ตอื่น ตั้ง `API_URL=http://localhost:4000 npm run dev` ตอนรันครับ
หน้าแอดมินจะเห็นเฉพาะบัญชี role ADMIN (ได้จาก `npm run db:seed`)

### ถ้า DB เดิมสร้างด้วย `prisma db push`

migration ชุดเก่าสร้างไม่ครบ (ขาดตาราง Lab, Solve ฯลฯ) ตอนนี้เติมแล้วในไฟล์ `20261122000000_sync_schema` ถ้า DB ของคุณมีตารางอยู่แล้ว ให้เลือกอย่างใดอย่างหนึ่ง

- ข้อมูลทดสอบ ลบได้: `npx prisma migrate reset`
- อยากเก็บข้อมูล: ทำให้ DB ตรงกับ schema ก่อน แล้ว `npx prisma migrate resolve --applied 20261122000000_sync_schema` จากนั้น `npm run db:deploy`

## คำสั่งที่ใช้บ่อย

| คำสั่ง (ใน `server/`) | ทำอะไร |
|---|---|
| `npm run dev` | รันพร้อม watch |
| `npm start` | รันแบบ production |
| `npm test` | รันเทสต์ |
| `npm run db:migrate` | สร้าง migration ใหม่ตอนแก้ schema |
| `npm run db:deploy` | apply migration ที่ยังไม่ได้รัน |
| `npm run db:seed` | seed ข้อมูล |

## ตัวแปร `.env` ของ server

| ตัวแปร | จำเป็น | หมายเหตุ |
|---|---|---|
| `DATABASE_URL` | ใช่ | |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | ใช่ | ต้องไม่ซ้ำกัน, production ยาว 32 ตัวขึ้นไป ไม่ตั้งแล้วเซิร์ฟเวอร์จะไม่ยอมเริ่ม |
| `CLIENT_ORIGIN` | production | origin ของหน้าเว็บ คั่นด้วยคอมมา |
| `TRUST_PROXY` | ถ้าอยู่หลัง Nginx | จำนวนชั้น proxy (เช่น `1`) ไม่งั้น rate limit จะเห็นทุกคนเป็น IP เดียว |
| `SEED_PASSWORD` | production | รหัสผ่าน admin ตอน seed |
| `ENABLE_DOCS` | ไม่ | `true` เพื่อเปิด `/api-docs` ใน production |
| `INSTANCE_DRIVER` | ไม่ | `dev` (ค่าเริ่มต้น ไม่สร้างคอนเทนเนอร์จริง) หรือ `docker` |
| `INSTANCE_CONTAINER_PORT` | ไม่ | พอร์ตของแล็บในคอนเทนเนอร์ ใช้กับ `docker` (ค่าเริ่มต้น 3001) |

## หมายเหตุ

- เริ่ม/หยุด/ต่อเวลาด่านทำงานผ่าน `/api/instances` มี reaper ปิดตัวที่หมดเวลาทุก 1 นาที ตัวสร้างแบบ `docker` เขียนไว้แล้วแต่ยังไม่เคยรันกับ Docker จริง และ URL ของด่านต้องมี reverse proxy ชี้ซับโดเมนไปที่พอร์ตของคอนเทนเนอร์เอง
- หลังดึงโค้ดชุดนี้ต้องรัน `npm run db:migrate` (migration `20261201000000_features` เพิ่มคำใบ้ ช่องโหว่ต่อด่าน และ audit log)
- ยังไม่มีระบบลืมรหัสผ่านและยืนยันอีเมล เพราะยังไม่มีบริการส่งอีเมล
- Flag เก็บเป็นข้อความธรรมดาใน DB เพราะ admin ต้องดู/แก้ได้
- `server/Dockerfile` เขียนไว้แล้ว แต่ยังไม่ได้ลอง build
