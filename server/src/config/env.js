// ตรวจค่า .env ตอนเริ่มโปรแกรม ถ้าไม่ครบหรือไม่ปลอดภัยให้หยุดทันที ดีกว่าทำงานผิดแบบเงียบ ๆ
const MIN_SECRET_LENGTH = 32;

export const validateEnv = (env = process.env) => {
  const problems = [];
  const isProd = env.NODE_ENV === 'production';
  const access = env.JWT_ACCESS_SECRET;
  const refresh = env.JWT_REFRESH_SECRET;

  if (!env.DATABASE_URL) problems.push('ต้องตั้ง DATABASE_URL');
  if (!access) problems.push('ต้องตั้ง JWT_ACCESS_SECRET');
  if (!refresh) problems.push('ต้องตั้ง JWT_REFRESH_SECRET');

  if (access && refresh && access === refresh) {
    problems.push('JWT_ACCESS_SECRET และ JWT_REFRESH_SECRET ต้องเป็นคนละค่ากัน');
  }

  if (isProd) {
    for (const [name, value] of [
      ['JWT_ACCESS_SECRET', access],
      ['JWT_REFRESH_SECRET', refresh],
    ]) {
      if (value && value.length < MIN_SECRET_LENGTH) {
        problems.push(`${name} ต้องยาวอย่างน้อย ${MIN_SECRET_LENGTH} ตัวอักษรเมื่อรันแบบ production`);
      }
    }
    if (!env.CLIENT_ORIGIN) problems.push('ต้องตั้ง CLIENT_ORIGIN เมื่อรันแบบ production');
  }

  return problems;
};

export const assertEnv = (env = process.env) => {
  const problems = validateEnv(env);
  if (problems.length > 0) {
    throw new Error(`ตั้งค่า .env ไม่ครบหรือไม่ปลอดภัย:\n- ${problems.join('\n- ')}`);
  }
};
