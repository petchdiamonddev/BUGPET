import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levelFromPoints } from '../src/utils/level.js';
import { solvePoints, penaltyPercent } from '../src/utils/hints.js';
import { validateSlots, resolveConfig, toLabConfig } from '../src/modules/instances/slots.js';
import { remainingMs, isExpired, extendedExpiry } from '../src/modules/instances/instances.rules.js';

test('เลเวลตามคะแนน', () => {
  assert.deepEqual(levelFromPoints(0), { level: 1, xp: 0, xpToNext: 50, nextLevelAt: 50 });
  assert.equal(levelFromPoints(49).level, 1);
  assert.equal(levelFromPoints(50).level, 2);
  assert.deepEqual(levelFromPoints(450), { level: 4, xp: 0, xpToNext: 350, nextLevelAt: 800 });
  assert.equal(levelFromPoints(-5).level, 1);
  assert.equal(levelFromPoints('abc').level, 1);
});

test('คำใบ้หักข้อละ 10% สูงสุด 50%', () => {
  assert.equal(solvePoints(100, 0), 100);
  assert.equal(solvePoints(100, 1), 90);
  assert.equal(solvePoints(250, 2), 200);
  assert.equal(solvePoints(100, 5), 50);
  assert.equal(solvePoints(100, 9), 50);
  assert.equal(solvePoints(10, 3), 7);
  assert.equal(solvePoints(1, 5), 1);
  assert.equal(penaltyPercent(-1), 0);
});

test('slots ต้องมี secure และชื่อถูกรูปแบบ', () => {
  assert.doesNotThrow(() => validateSlots({ search: ['secure', 'sqli'] }));
  assert.throws(() => validateSlots({ search: ['sqli'] }), { code: 'INVALID_SLOTS' });
  assert.throws(() => validateSlots({ 'Bad Name': ['secure'] }), { code: 'INVALID_SLOTS' });
  assert.throws(() => validateSlots({ a: [] }), { code: 'INVALID_SLOTS' });
  assert.throws(() => validateSlots([]), { code: 'INVALID_SLOTS' });
});

test('resolveConfig เติม secure ให้ slot ที่ไม่ได้เลือก และไม่ยอมค่านอก catalog', () => {
  const slots = { search: ['secure', 'sqli'], jwt: ['secure', 'weak'] };
  const out = resolveConfig(slots, { search: 'sqli' });
  assert.deepEqual(out, { search: 'sqli', jwt: 'secure' });
  assert.equal(toLabConfig(out), 'search=sqli,jwt=secure');
  assert.throws(() => resolveConfig(slots, { search: 'xss' }), { code: 'INVALID_CONFIG' });
  assert.throws(() => resolveConfig(slots, { nope: 'secure' }), { code: 'INVALID_CONFIG' });
  assert.deepEqual(resolveConfig({}, {}), {});
});

test('เวลาของอินสแตนซ์และการต่อเวลา', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  const inst = { startedAt: new Date(now - 30 * 60_000), expiresAt: new Date(now + 10 * 60_000) };
  assert.equal(remainingMs(inst, now), 600_000);
  assert.equal(isExpired(inst, now), false);
  assert.equal(isExpired({ ...inst, expiresAt: new Date(now) }, now), true);
  // timeout 60 นาที: ต่อได้ +60 จากเวลาหมดเดิม แต่ไม่เกิน start + 120
  assert.equal(extendedExpiry(inst, 60, now).getTime(), now + 70 * 60_000);
  const late = { ...inst, expiresAt: new Date(now + 50 * 60_000) };
  assert.equal(extendedExpiry(late, 60, now).getTime(), inst.startedAt.getTime() + 120 * 60_000);
  const early = { startedAt: new Date(now), expiresAt: new Date(now + 60 * 60_000) };
  assert.equal(extendedExpiry(early, 60, now).getTime(), now + 120 * 60_000);
});
