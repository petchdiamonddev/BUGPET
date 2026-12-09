// รหัสผ่านอย่างน้อย 8 ตัวอักษร ต้องมีทั้งตัวอักษรและตัวเลข
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

// bcrypt ใช้แค่ 72 ไบต์แรก ส่วนที่เกินจะถูกตัดทิ้งเงียบ ๆ จึงห้ามยาวเกินนี้
export const PASSWORD_MAX_BYTES = 72;

// รหัสผ่านที่ถูกใช้บ่อยที่สุด (ผ่านกฎตัวอักษร+ตัวเลข แต่โดนเดาได้ในไม่กี่ครั้ง)
const COMMON = new Set([
  'password1', 'password12', 'password123', 'password1234', 'passw0rd', 'passw0rd1', 'p@ssw0rd', 'p@ssw0rd1', 'p@ssword1',
  '12345678', '123456789', '1234567890', 'qwerty123', 'qwerty1234', 'qwertyuiop1', 'abc12345', 'abcd1234', 'abc123456', '1q2w3e4r',
  'iloveyou1', 'welcome1', 'welcome123', 'admin123', 'admin1234', 'letmein123', 'monkey123', 'dragon123', 'football1', 'master123',
  'changeme1', 'test1234', 'user1234', 'bugpet123', 'bugpet1234', 'petbug123',
]);
export const PASSWORD_COMMON_MESSAGE = 'รหัสผ่านนี้เดาง่ายเกินไป (เป็นรหัสผ่านที่คนทั่วไปใช้บ่อย) กรุณาตั้งใหม่';

export const PASSWORD_RULE_MESSAGE =
  'รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร และต้องประกอบด้วยทั้งตัวอักษรและตัวเลข';

export const PASSWORD_TOO_LONG_MESSAGE =
  'รหัสผ่านยาวเกินไป (ไม่เกิน 72 ไบต์ โดยตัวอักษรไทย 1 ตัวนับเป็น 3 ไบต์)';

/** คืนข้อความ error ถ้ารหัสผ่านไม่ผ่านเงื่อนไข ถ้าผ่านคืน null */
export const checkPassword = (password) => {
  const value = String(password ?? '');
  if (!PASSWORD_REGEX.test(value)) return PASSWORD_RULE_MESSAGE;
  if (Buffer.byteLength(value, 'utf8') > PASSWORD_MAX_BYTES) return PASSWORD_TOO_LONG_MESSAGE;
  if (COMMON.has(value.toLowerCase())) return PASSWORD_COMMON_MESSAGE;
  return null;
};
