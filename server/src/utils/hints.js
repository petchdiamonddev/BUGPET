// คำใบ้แต่ละข้อที่เปิด หักคะแนนด่านข้อละ 10% แต่ไม่เกิน 50%
export const HINT_PENALTY_PERCENT = 10;
export const MAX_PENALTY_PERCENT = 50;

export const penaltyPercent = (hintsUsed) =>
  Math.min(MAX_PENALTY_PERCENT, Math.max(0, hintsUsed) * HINT_PENALTY_PERCENT);

// คะแนนที่ได้จริงของด่าน หลังหักคำใบ้ (ปัดลง และไม่ต่ำกว่า 1)
export const solvePoints = (labPoints, hintsUsed = 0) =>
  Math.max(1, Math.floor((labPoints * (100 - penaltyPercent(hintsUsed))) / 100));
