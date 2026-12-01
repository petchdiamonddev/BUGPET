-- คำใบ้ ช่องโหว่ที่เลือกได้ต่อด่าน
ALTER TABLE "Lab" ADD COLUMN "hints" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Lab" ADD COLUMN "slots" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "Lab" ADD COLUMN "config" JSONB NOT NULL DEFAULT '{}';

-- จำนวนคำใบ้ที่ใช้ตอนแก้ด่าน
ALTER TABLE "Solve" ADD COLUMN "hintsUsed" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "HintUnlock" (
    "userId" INTEGER NOT NULL,
    "labId" INTEGER NOT NULL,
    "hintIndex" INTEGER NOT NULL,
    "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HintUnlock_pkey" PRIMARY KEY ("userId","labId","hintIndex")
);

CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "actorId" INTEGER,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt" DESC);
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

ALTER TABLE "HintUnlock" ADD CONSTRAINT "HintUnlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HintUnlock" ADD CONSTRAINT "HintUnlock_labId_fkey" FOREIGN KEY ("labId") REFERENCES "Lab"("id") ON DELETE CASCADE ON UPDATE CASCADE;
