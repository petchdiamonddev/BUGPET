import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEnv, assertEnv } from '../src/config/env.js';

const base = {
  DATABASE_URL: 'postgresql://x',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
};

test('ค่าครบ ไม่มีปัญหา', () => {
  assert.deepEqual(validateEnv(base), []);
});

test('ขาด secret / DATABASE_URL', () => {
  assert.equal(validateEnv({}).length, 3);
});

test('access กับ refresh secret ซ้ำกันไม่ได้', () => {
  const problems = validateEnv({ ...base, JWT_REFRESH_SECRET: base.JWT_ACCESS_SECRET });
  assert.equal(problems.length, 1);
});

test('dev ยอม secret สั้น แต่ production ไม่ยอม', () => {
  const weak = { ...base, JWT_ACCESS_SECRET: 'short', JWT_REFRESH_SECRET: 'short2' };
  assert.deepEqual(validateEnv(weak), []);
  const prod = validateEnv({ ...weak, NODE_ENV: 'production', CLIENT_ORIGIN: 'https://x.com' });
  assert.equal(prod.length, 2);
});

test('production ต้องมี CLIENT_ORIGIN', () => {
  assert.equal(validateEnv({ ...base, NODE_ENV: 'production' }).length, 1);
});

test('assertEnv โยน error เมื่อมีปัญหา', () => {
  assert.throws(() => assertEnv({}), /ตั้งค่า .env/);
  assert.doesNotThrow(() => assertEnv(base));
});
