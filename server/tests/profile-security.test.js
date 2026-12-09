import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanDisplayName, cleanLocation, cleanWebsite } from '../src/modules/auth/profile.rules.js';
import { riskSignals } from '../src/modules/admin/risk.rules.js';

test('displayName/location: ตัดช่องว่าง จำกัดความยาว และว่างเป็น null', () => {
  assert.equal(cleanDisplayName(undefined), undefined);
  assert.equal(cleanDisplayName('  สมชาย   ใจดี '), 'สมชาย ใจดี');
  assert.equal(cleanDisplayName('   '), null);
  assert.equal(cleanDisplayName('x'.repeat(100)).length, 40);
  assert.equal(cleanLocation('x'.repeat(100)).length, 60);
});

test('website: รับเฉพาะ http/https และเติม https:// ให้', () => {
  assert.equal(cleanWebsite(undefined), undefined);
  assert.equal(cleanWebsite(''), null);
  assert.equal(cleanWebsite('example.com'), 'https://example.com/');
  assert.equal(cleanWebsite('http://example.com/a'), 'http://example.com/a');
  for (const bad of ['javascript:alert(1)', 'ftp://example.com', 'https://u:p@example.com', 'localhost', 'https://' + 'a'.repeat(250) + '.com']) {
    assert.ok(cleanWebsite(bad)?.error, bad);
  }
});

test('riskSignals: ระดับสัญญาณเสี่ยง', () => {
  const base = { failedLogins: 0, failed24h: 0, sharedIpUsers: 0, fastSolves: 0, isBanned: false, noConsent: false };
  assert.deepEqual(riskSignals(base), []);
  assert.equal(riskSignals({ ...base, failed24h: 5 })[0].code, 'MANY_FAILED_LOGINS');
  assert.equal(riskSignals({ ...base, failedLogins: 3 })[0].code, 'FAILED_LOGINS');
  assert.equal(riskSignals({ ...base, sharedIpUsers: 3 })[0].level, 'high');
  assert.equal(riskSignals({ ...base, sharedIpUsers: 1 })[0].level, 'low');
  assert.equal(riskSignals({ ...base, fastSolves: 2 })[0].code, 'FAST_SOLVES');
  assert.deepEqual(riskSignals({ ...base, isBanned: true, noConsent: true }).map((r) => r.code), ['BANNED', 'NO_CONSENT']);
});

