import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPassword,
  PASSWORD_RULE_MESSAGE,
  PASSWORD_TOO_LONG_MESSAGE,
} from '../src/utils/password.js';

test('รหัสผ่านที่ถูกต้อง', () => {
  assert.equal(checkPassword('Petbug2026'), null);
});

test('สั้นกว่า 8 ตัว', () => {
  assert.equal(checkPassword('abc123'), PASSWORD_RULE_MESSAGE);
});

test('ไม่มีตัวเลข / ไม่มีตัวอักษร', () => {
  assert.equal(checkPassword('abcdefgh'), PASSWORD_RULE_MESSAGE);
  assert.equal(checkPassword('12345678'), PASSWORD_RULE_MESSAGE);
});

test('ค่าว่าง / undefined', () => {
  assert.equal(checkPassword(''), PASSWORD_RULE_MESSAGE);
  assert.equal(checkPassword(undefined), PASSWORD_RULE_MESSAGE);
});

test('ยาวเกิน 72 ไบต์ไม่ผ่าน แต่พอดี 72 ผ่าน', () => {
  assert.equal(checkPassword('a1' + 'x'.repeat(70)), null);
  assert.equal(checkPassword('a1' + 'x'.repeat(71)), PASSWORD_TOO_LONG_MESSAGE);
});

test('นับเป็นไบต์ ไม่ใช่ตัวอักษร (ไทย 1 ตัว = 3 ไบต์)', () => {
  // 'a1' + ไทย 24 ตัว = 2 + 72 ไบต์ = 74 ไบต์ แม้จะมีแค่ 26 ตัวอักษร
  assert.equal(checkPassword('a1' + 'ก'.repeat(24)), PASSWORD_TOO_LONG_MESSAGE);
  assert.equal(checkPassword('a1' + 'ก'.repeat(23)), null);
});
