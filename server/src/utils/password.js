// รหัสผ่านอย่างน้อย 8 ตัวอักษร ต้องมีทั้งตัวอักษรและตัวเลข
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

// bcrypt ใช้แค่ 72 ไบต์แรก ส่วนที่เกินจะถูกตัดทิ้งเงียบ ๆ จึงห้ามยาวเกินนี้
export const PASSWORD_MAX_BYTES = 72;

export const PASSWORD_RULE_MESSAGE =
  'รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร และต้องประกอบด้วยทั้งตัวอักษรและตัวเลข';

export const PASSWORD_TOO_LONG_MESSAGE =
  'รหัสผ่านยาวเกินไป (ไม่เกิน 72 ไบต์ โดยตัวอักษรไทย 1 ตัวนับเป็น 3 ไบต์)';

/** คืนข้อความ error ถ้ารหัสผ่านไม่ผ่านเงื่อนไข ถ้าผ่านคืน null */
export const checkPassword = (password) => {
  const value = String(password ?? '');
  if (!PASSWORD_REGEX.test(value)) return PASSWORD_RULE_MESSAGE;
  if (Buffer.byteLength(value, 'utf8') > PASSWORD_MAX_BYTES) return PASSWORD_TOO_LONG_MESSAGE;
  return null;
};
