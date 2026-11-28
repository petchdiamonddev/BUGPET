import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRefresh, REFRESH_GRACE_MS } from '../src/modules/auth/session.rules.js';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const make = (over = {}) => ({
  tokenHash: 'current',
  prevTokenHash: null,
  rotatedAt: null,
  expiresAt: new Date(NOW + 60_000),
  ...over,
});

test('ไม่มีเซสชัน -> MISSING', () => {
  assert.equal(evaluateRefresh(null, 'x', NOW), 'MISSING');
});

test('เซสชันหมดอายุ -> EXPIRED', () => {
  const s = make({ expiresAt: new Date(NOW - 1) });
  assert.equal(evaluateRefresh(s, 'current', NOW), 'EXPIRED');
});

test('token ปัจจุบัน -> ROTATE', () => {
  assert.equal(evaluateRefresh(make(), 'current', NOW), 'ROTATE');
});

test('token ใบก่อนหน้าภายในช่วงผ่อนผัน -> GRACE', () => {
  const s = make({
    tokenHash: 'new',
    prevTokenHash: 'old',
    rotatedAt: new Date(NOW - 5_000),
  });
  assert.equal(evaluateRefresh(s, 'old', NOW), 'GRACE');
});

test('token ใบก่อนหน้าเกินช่วงผ่อนผัน -> REUSE', () => {
  const s = make({
    tokenHash: 'new',
    prevTokenHash: 'old',
    rotatedAt: new Date(NOW - REFRESH_GRACE_MS - 1),
  });
  assert.equal(evaluateRefresh(s, 'old', NOW), 'REUSE');
});

test('token ที่ไม่เคยเป็นของเซสชันนี้ -> REUSE', () => {
  const s = make({ prevTokenHash: 'old', rotatedAt: new Date(NOW - 1_000) });
  assert.equal(evaluateRefresh(s, 'stranger', NOW), 'REUSE');
});

test('ยังไม่เคยหมุน แต่ส่ง token แปลกมา -> REUSE', () => {
  assert.equal(evaluateRefresh(make(), 'stranger', NOW), 'REUSE');
});
