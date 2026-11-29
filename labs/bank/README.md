# PetBank Lab (ธนาคารจำลองภาษาไทย)

แอปธนาคารออนไลน์ภาษาไทยที่เลือกได้ว่าจะให้ "จุดไหน" มีช่องโหว่ ใช้เป็น Template ของแพลตฟอร์ม BUGPET

## หลักการ
แต่ละฟีเจอร์เป็น **slot** ที่มี 2 แบบ: `secure` (ปลอดภัย) กับตัวช่องโหว่ เลือกด้วย env `LAB_CONFIG`
slot ที่ไม่ระบุ = secure จึงเปิดทีละช่องโหว่หรือหลายช่องพร้อมกันก็ได้

| slot | variant | ช่องโหว่ | เป้าหมาย (หา flag) |
|---|---|---|---|
| `voucher` | `race_condition` | ยิงแลกโค้ด `WELCOME1500` พร้อมกันได้หลายครั้ง | ปั๊มยอดเงินให้ถึง `3,000` บาท แล้วเรียก `POST /api/vault/unlock` |
| `statement` | `idor` | ดูสลิปธุรกรรมของบัญชีอื่นได้ที่ `GET /api/transactions/:id` | เปิดดูรายการ `#1` ของผู้จัดการเพื่ออ่าน `memo` ที่มี flag |
| `transfer_csrf` | `csrf` | `POST /api/transfer` ไม่ตรวจ CSRF token | โอนเงินได้โดยไม่ต้องใช้ `x-csrf-token` |
| `otp` | `weak_otp` | OTP ของ `admin@petbank.lab` เป็นเลข 4 หลัก (`0042`) และไม่จำกัดครั้งที่เดา | ยืนยัน OTP ที่ `POST /api/auth/verify-otp` เพื่อรับ flag |

## ตัวแปร env
- `LAB_CONFIG` เช่น `voucher=race_condition,statement=idor` หรือ `{"otp":"weak_otp"}`
- `LAB_FLAG` flag ต่อ instance
- `JWT_KEY` คีย์สำหรับเซ็น JWT
- `PROD_DB_*` หรือ `DATABASE_URL` ข้อมูล Postgres

## รัน
```bash
docker compose -f docker-compose.example.yml up --build
# เปิด http://localhost:3001
```
บัญชีผู้ใช้งานตัวอย่าง: `somchai@petbank.lab` / `Somchai@2026`

## ทดสอบ
```bash
node --test tests/slots.test.js
```
