-- avatarColor ไม่เคยถูกใช้ เปลี่ยนชื่อเป็น avatar เพื่อเก็บลายรูปประจำตัวที่ผู้ใช้เลือก
ALTER TABLE "User" RENAME COLUMN "avatarColor" TO "avatar";
