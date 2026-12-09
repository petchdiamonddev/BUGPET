import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { randomAvatar, isImageAvatar, imageAvatarCode } from '../src/modules/avatars/avatar.rules.js';

process.env.DATABASE_URL = 'postgres://x';
const { processAvatar } = await import('../src/modules/avatars/avatar.service.js');

test('randomAvatar สร้างรหัส p:<seed>:<hue> ที่ hue ไม่เกิน 359 เสมอ', () => {
  for (let i = 0; i < 500; i += 1) {
    const m = /^p:(\d{1,6}):(\d{1,3})$/.exec(randomAvatar());
    assert.ok(m && Number(m[2]) <= 359);
  }
  assert.equal(randomAvatar(() => 0.5), 'p:500000:180');
});

test('รหัสรูปอัปโหลดมีรูปแบบ img:<เวลา> และรหัสลายไม่ถูกนับว่าเป็นรูป', () => {
  assert.ok(isImageAvatar(imageAvatarCode(123)));
  assert.ok(!isImageAvatar('img:abc'));
  assert.ok(!isImageAvatar('p:1:2'));
  assert.ok(!isImageAvatar(null));
});

test('processAvatar ย่อเป็น webp 256x256 ตัด metadata และปฏิเสธไฟล์ที่ไม่ใช่รูป', async () => {
  const src = await sharp({ create: { width: 800, height: 400, channels: 3, background: '#c33' } })
    .jpeg().withMetadata({ exif: { IFD0: { Copyright: 'secret' } } }).toBuffer();
  const out = await processAvatar(src);
  const meta = await sharp(out).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, 256);
  assert.equal(meta.height, 256);
  assert.equal(meta.exif, undefined);
  await assert.rejects(() => processAvatar(Buffer.from('<svg onload=alert(1)>')), { code: 'INVALID_IMAGE' });
  await assert.rejects(() => processAvatar(Buffer.from('GIF89a not really')), { code: 'INVALID_IMAGE' });
});
