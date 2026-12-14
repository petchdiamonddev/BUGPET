# BUGPET

ระบบจำลองช่องโหว่ความปลอดภัยทางไซเบอร์

backend อยู่ใน `server/` (Express + Prisma + PostgreSQL) หน้าเว็บอยู่ใน `client/` (React + Vite)

## รันทั้งระบบด้วย Docker

```bash
cp .env.example .env      # ตั้ง POSTGRES_PASSWORD, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, SEED_PASSWORD
docker compose up -d --build
docker compose run --rm server npx prisma db seed   # ครั้งแรกเท่านั้น สร้างบัญชี admin และข้อมูลตัวอย่าง
```

เปิด `http://localhost:8080` (เปลี่ยนพอร์ตด้วย `WEB_PORT` และแก้ `CLIENT_ORIGIN` ให้ตรงกัน) ตอนเริ่ม server จะรัน migration ที่ค้างอยู่ให้เอง nginx ในคอนเทนเนอร์ `web` ส่ง `/api` ไปที่ `server` ส่วนฐานข้อมูลเปิดแค่ที่ `127.0.0.1:5432`

ถ้าเปิดผ่าน http บนเครื่องอื่นที่ไม่ใช่ localhost ให้ตั้ง `COOKIE_SECURE=false` ไม่งั้นเบราว์เซอร์จะไม่เก็บ cookie ล็อกอิน (ถ้าขึ้น production จริงควรใช้ HTTPS แล้วปล่อยค่าเริ่มต้น)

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
| `COOKIE_SECURE` | ไม่ | `false` เพื่อปิด cookie แบบ secure ตอนทดลองผ่าน http (ค่าเริ่มต้น: เปิดใน production) |
| `INSTANCE_DRIVER` | ไม่ | `dev` (ค่าเริ่มต้น ไม่สร้างคอนเทนเนอร์จริง) หรือ `docker` |
| `INSTANCE_CONTAINER_PORT` | ไม่ | พอร์ตของแล็บในคอนเทนเนอร์ ใช้กับ `docker` (ค่าเริ่มต้น 3001) |

## หมายเหตุ

- เริ่ม/หยุด/ต่อเวลาด่านทำงานผ่าน `/api/instances` มี reaper ปิดตัวที่หมดเวลาทุก 1 นาที ตัวสร้างแบบ `docker` ดูหัวข้อ "ระบบรันด่านจริง" ด้านล่าง
- หลังดึงโค้ดชุดนี้ต้องรัน `npm run db:migrate` (migration `20261201000000_features` เพิ่มคำใบ้ ช่องโหว่ต่อด่าน และ audit log)
- ยังไม่มีระบบลืมรหัสผ่านและยืนยันอีเมล เพราะยังไม่มีบริการส่งอีเมล
- Flag เก็บเป็นข้อความธรรมดาใน DB เพราะ admin ต้องดู/แก้ได้
- Docker ชุดนี้ build และรันจริงแล้ว (Docker Desktop บน Windows) ยังไม่เคยทดสอบบน Linux server จริง

## ความเป็นส่วนตัวและความปลอดภัยของข้อมูล (PDPA)

- สมัครสมาชิกต้องติ๊กยอมรับข้อกำหนด/นโยบายความเป็นส่วนตัว ระบบบันทึกเวลาและเวอร์ชัน (`TERMS_VERSION` ใน `server/src/config/legal.js` และ `client/src/legal.js` ต้องตรงกัน)
- เก็บ IP และประวัติเข้าสู่ระบบ (`LoginEvent`) ไว้ 90 วันแล้วลบอัตโนมัติ (`server/src/modules/admin/retention.js`)
- ผู้ใช้ดาวน์โหลดข้อมูลตัวเองได้ที่ `GET /api/auth/me/export` และลบบัญชีได้เอง
- แอดมินเห็น IP/อุปกรณ์/ประวัติล็อกอิน/สัญญาณเสี่ยงของผู้ใช้ และทุกครั้งที่เปิดดูจะถูกบันทึกใน audit log (`user.view`)
- หน้า `/terms` `/privacy` `/cookies` `/rules` เป็นเอกสารตัวอย่างสำหรับโครงงาน ต้องแก้ข้อมูลผู้ให้บริการใน `client/src/legal.js` และให้ผู้เชี่ยวชาญตรวจก่อนใช้งานจริง
- ต้องรัน migration `20261209000000_profile_security_consent` (`npx prisma migrate deploy`)
- รูปประจำตัว: ระบบสุ่มลายให้ครั้งเดียวตอนสร้างบัญชี (`avatarGenerated`) ผู้ใช้เปลี่ยนได้โดยอัปโหลดรูปเองเท่านั้น (PNG/JPEG/WebP ไม่เกิน 2 MB, ย่อเป็น webp 256x256 ด้วย `sharp` และตัด metadata, เก็บใน DB ตาราง `AvatarImage`) การเปลี่ยน/ลบรูปมีผลเมื่อกดบันทึก ลบรูปแล้วกลับไปใช้ลายเดิม ต้องรัน migration `20261209010000_user_avatar`, `20261209020000_avatar_image`, `20261209030000_avatar_generated`

## ชุดทดสอบความปลอดภัย

- `cd server && npm test` — unit/http test (mock DB)
- `cd server && npm run test:security` — ยิงเข้า server จริง 137 ข้อ (JWT ปลอม, refresh reuse, IDOR, mass assignment, SQLi/XSS, อัปโหลดไฟล์อันตราย/decompression bomb, rate limit, แบนบัญชี ฯลฯ) ใช้กับ DB ทดสอบเท่านั้น และควรรีสตาร์ท server ก่อนรันทุกครั้ง (ใช้เวลา ~1.5 นาที)

## การดูแลระบบ (operations)

- สำรองฐานข้อมูล: `./scripts/backup.sh` (เก็บ 14 วันใน `backups/` ตั้ง `KEEP_DAYS` เปลี่ยนได้ ตั้ง cron ให้รันทุกคืน) กู้ด้วย `./scripts/restore.sh backups/<ไฟล์>.sql.gz` **ต้องลองกู้ในเครื่องทดสอบสักครั้งก่อนเชื่อถือ** สคริปต์ยังไม่เคยรันกับ Docker จริง
- `GET /api/ready` เช็กว่าต่อ DB ได้ (ใช้เป็น healthcheck ของ server) ส่วน `/api/health` ตอบแค่ว่าโปรเซสยังอยู่
- CI (`.github/workflows/ci.yml`) รัน test, build และ docker build ทุก PR
- nginx จำกัด body 3 MB และใส่ security headers (CSP ฯลฯ) จาก `client/security-headers.conf` ถ้าเพิ่มสคริปต์หรือฟอนต์จากภายนอกต้องแก้ CSP ที่นั่น (ยังไม่เคยลองในเบราว์เซอร์จริงผ่าน nginx)
- ลบผู้ใช้/แบน/ลบหรือปิดด่าน จะปิดคอนเทนเนอร์ที่ผู้ใช้หรือด่านนั้นรันอยู่ด้วย
- rate limit ส่ง flag นับต่อผู้ใช้ ส่วน refresh นับต่ออุปกรณ์ (แฮช cookie)

## ระบบรันด่านจริง (`INSTANCE_DRIVER=docker`)

```bash
./scripts/build-labs.sh                        # สร้าง image ของด่านทั้ง 4 (bank conduit ecommerce todo) ครั้งแรกใช้เวลาหลายนาที
# ใน .env ตั้ง INSTANCE_DRIVER=docker
docker compose --profile labs up -d --build    # เพิ่ม socket-proxy และ traefik
docker compose exec server npx prisma db seed  # เพิ่มด่านจริง (ด่านตัวอย่างที่ไม่มี image จะถูกปิดไว้)
```

ผู้เล่นกดเริ่มด่านแล้วจะได้ลิงก์เช่น `http://lab-xxxxxx.localhost:8081` (เบราว์เซอร์ resolve `*.localhost` เอง; `LAB_PROXY_PORT`, `LAB_URL_PORT`, `BASE_LAB_DOMAIN`, `LAB_URL_SCHEME` ปรับได้)

- แต่ละอินสแตนซ์ได้เครือข่าย `--internal` ของตัวเอง (ออกอินเทอร์เน็ตไม่ได้ คุยกับด่านอื่นไม่ได้) พร้อม Postgres เฉพาะตัว (เก็บใน tmpfs หายเมื่อปิดด่าน) และแอปที่ read-only, `cap-drop ALL`, จำกัด 512 MB / 1 CPU / 200 pids
- flag สุ่มใหม่ทุกครั้งที่เริ่มด่าน (เก็บใน `LabInstance.flag`) ตรวจคำตอบกับ flag ของผู้ใช้คนนั้นเท่านั้น flag ที่ admin เห็นใน `Lab.flag` ไม่ถูกใช้ตรวจเมื่อรันแบบ docker
- จำกัดด่านที่รันพร้อมกันด้วย `MAX_INSTANCES` (ค่าเริ่มต้น 20) ตอนเริ่มระบบและทุก 10 นาที server จะลบคอนเทนเนอร์/เครือข่ายที่ค้างโดยไม่มีอินสแตนซ์ใน DB
- server คุม Docker ผ่าน `docker-socket-proxy` (เปิดเฉพาะ container/network/image) **ไม่ใช่ความปลอดภัยเต็มรูปแบบ**: proxy กรองตาม endpoint ไม่ได้กรองเนื้อหา ถ้า server ถูกยึดก็ยังสร้างคอนเทนเนอร์พิเศษสิทธิ์ได้ ตอนขึ้นจริงให้รันด่านบนเครื่องแยกที่ไม่มีข้อมูลอื่น
- ยังไม่ได้ทดสอบ: การเล่นจนแก้ด่านได้จริงทั้ง 4 ด่านด้วยช่องโหว่ (ทดสอบแค่เริ่ม/เปิดหน้า/ตรวจ flag/หยุด/เก็บกวาด), การรันหลายคนพร้อมกันใกล้ `MAX_INSTANCES`, HTTPS, และการทำงานบน Linux
