# Todo & Ops Lab

เว็บจัดการงาน Todo พร้อมเครื่องมือ Ops ที่เลือกได้ว่าจะให้ "จุดไหน" มีช่องโหว่ ใช้เป็น Template ของแพลตฟอร์ม BUGPET
ดัดแปลงจาก [nasso/todo-react-express-postgres](https://github.com/nasso/todo-react-express-postgres) (MIT) ดู `LICENSE`

## หลักการ
แต่ละฟีเจอร์เป็น **slot** ที่มี 2 แบบ: `secure` (ปลอดภัย) กับตัวช่องโหว่ เลือกด้วย env `LAB_CONFIG`
slot ที่ไม่ระบุ = secure จึงเปิดทีละช่องโหว่หรือหลายช่องพร้อมกันก็ได้ และไม่มีค่า config ส่งไปฝั่ง client

| slot | variant | ช่องโหว่ | เป้าหมาย (หา flag) |
|---|---|---|---|
| `diagnostics` | `cmd_injection` | OS Command Injection ที่ `POST /api/todos/ping` | รันคำสั่งอ่านไฟล์ `/tmp/petbug-todo-lab/flag.txt` หรือ env `LAB_FLAG` |
| `link_preview` | `ssrf` | SSRF ที่ `POST /api/todos/fetch-title` | ดึง `http://127.0.0.1:3001/internal/flag` |
| `export` | `path_traversal` | Path Traversal ที่ `GET /api/todos/export?file=` | อ่าน `../flag.txt` |
| `template` | `ssti` | SSTI (Template Injection) ที่ `POST /api/todos/render` | อ่าน `${env.LAB_FLAG}` |

## ตัวแปร env
- `LAB_CONFIG` เช่น `diagnostics=cmd_injection,export=path_traversal` หรือ `{"link_preview":"ssrf"}` (ค่าผิดจะไม่ยอมสตาร์ท)
- `LAB_FLAG` flag ต่อ instance (เก็บใน `/internal/flag`, `/tmp/petbug-todo-lab/flag.txt`, และ `env`)
- `PROD_DB_*` หรือ `DATABASE_URL` ข้อมูล Postgres

## รัน
```bash
docker compose -f docker-compose.example.yml up --build
# เปิด http://localhost:3001
```
ตอนสตาร์ท จะสร้างตาราง `todos` และ seed ข้อมูลตัวอย่างให้เอง (ทำซ้ำได้)

## ทดสอบ
ต้องมี Postgres ตั้ง `DEV_DB_*` หรือ `DATABASE_URL` แล้วรัน
```bash
cd backend && npm run build && node --test tests/slots.test.js
```
ทดสอบทุก slot ทั้งกรณีเปิด (เจาะได้) และปิด (เจาะไม่ได้)

## สิ่งที่แก้จากต้นฉบับ
เปลี่ยนจาก Prisma เป็น `pg` เพื่อสร้างตารางและ seed อัตโนมัติตอนสตาร์ทโดยไม่ติดปัญหา binary บน Alpine, ย้ายจาก pnpm เป็น npm workspaces, เพิ่มเสิร์ฟ frontend ใน production, เพิ่มระบบ `LAB_CONFIG` slot และเครื่องมือ Ops (ping, fetch-title, export, render)
