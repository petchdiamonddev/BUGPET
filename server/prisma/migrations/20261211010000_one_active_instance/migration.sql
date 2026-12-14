-- ผู้ใช้หนึ่งคนมีอินสแตนซ์ที่ใช้งานอยู่ได้ไม่เกินหนึ่งตัว (กันคำขอเริ่มด่านที่ยิงพร้อมกัน)
-- ก่อนสร้าง index ปิดตัวซ้ำเก่าที่เหลือค้าง เหลือตัวล่าสุดของแต่ละผู้ใช้ (ตัวที่ปิดจะถูกเก็บกวาดคอนเทนเนอร์โดย orphan sweep)
UPDATE "LabInstance" SET "status" = 'STOPPED', "stoppedAt" = NOW(), "stopReason" = 'DUPLICATE'
WHERE "status" IN ('STARTING', 'RUNNING')
  AND "id" NOT IN (
    SELECT DISTINCT ON ("userId") "id" FROM "LabInstance"
    WHERE "status" IN ('STARTING', 'RUNNING')
    ORDER BY "userId", "startedAt" DESC
  );

CREATE UNIQUE INDEX "LabInstance_one_active_per_user" ON "LabInstance"("userId") WHERE "status" IN ('STARTING', 'RUNNING');
