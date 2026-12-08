import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanDisplayName, cleanLocation, cleanWebsite } from '../src/modules/auth/profile.rules.js';
import { buildCalendar } from '../src/modules/leaderboard/calendar.rules.js';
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

test('buildCalendar: นับต่อวันตามเวลาไทยและคำนวณสตรีค', () => {
  const now = new Date('2026-12-09T05:00:00Z'); // 12:00 น. ไทย
  const solves = [
    { solvedAt: new Date('2026-12-09T01:00:00Z') },
    { solvedAt: new Date('2026-12-08T20:00:00Z') }, // 03:00 ไทยของวันที่ 9 (ข้ามวันตามเวลาไทย)
    { solvedAt: new Date('2026-12-08T03:00:00Z') },
    { solvedAt: new Date('2026-12-07T03:00:00Z') },
    { solvedAt: new Date('2026-12-01T03:00:00Z') },
  ];
  const c = buildCalendar(solves, now, 30);
  assert.equal(c.days.length, 30);
  assert.equal(c.days.at(-1).date, '2026-12-09');
  assert.equal(c.days.at(-1).count, 2);
  assert.equal(c.total, 5);
  assert.equal(c.activeDays, 4);
  assert.equal(c.currentStreak, 3);
  assert.equal(c.longestStreak, 3);
});

test('buildCalendar: วันนี้ยังไม่เล่นไม่ทำให้สตรีคขาด', () => {
  const c = buildCalendar([{ solvedAt: new Date('2026-12-08T03:00:00Z') }], new Date('2026-12-09T05:00:00Z'), 10);
  assert.equal(c.currentStreak, 1);
  assert.equal(buildCalendar([], new Date(), 10).currentStreak, 0);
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
