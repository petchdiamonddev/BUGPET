-- เก็บลายที่ระบบสุ่มให้ตอนสร้างบัญชี แยกจาก avatar ที่อาจเป็นรูปที่ผู้ใช้อัปโหลด
ALTER TABLE "User" ADD COLUMN "avatarGenerated" TEXT;
UPDATE "User" SET "avatarGenerated" = "avatar" WHERE "avatar" LIKE 'p:%';
