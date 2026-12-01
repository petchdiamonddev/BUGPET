// เลเวลคิดจากคะแนนรวม: เลเวล L เริ่มที่ 50 × (L-1)² คะแนน (1: 0, 2: 50, 3: 200, 4: 450, 5: 800)
const LEVEL_STEP = 50;

export const levelStart = (level) => LEVEL_STEP * (level - 1) ** 2;

export const levelFromPoints = (points) => {
  const p = Math.max(0, Math.floor(Number(points) || 0));
  const level = Math.floor(Math.sqrt(p / LEVEL_STEP)) + 1;
  const start = levelStart(level);
  const next = levelStart(level + 1);
  return { level, xp: p - start, xpToNext: next - start, nextLevelAt: next };
};
