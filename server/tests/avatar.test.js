import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { randomAvatar, isImageAvatar, imageAvatarCode } from '../src/modules/avatars/avatar.rules.js';
import { cleanAvatar } from '../src/modules/auth/profile.rules.js';

process.env.DATABASE_URL = 'postgres://x';
const { processAvatar } = await import('../src/modules/avatars/avatar.service.js');

test('randomAvatar สร้างรหัสที่ผ่านการตรวจของ cleanAvatar เสมอ', () => {
  for (let i = 0; i < 200; i += 1) assert.ok(!cleanAvatar(randomAvatar())?.error);
  const a = randomAvatar(() => 0.5);
  assert.equal(a, 'p:500000:180');
  assert.ok(!cleanAvatar(a)?.error);
});

test('รหัสรูปอัปโหลด (img:) ตั้งผ่าน PATCH ไม่ได้ ต้องผ่านการอัปโหลดเท่านั้น', () => {
  assert.ok(isImageAvatar(imageAvatarCode(123)));
  assert.ok(cleanAvatar('img:123')?.error);
  assert.ok(!isImageAvatar('img:abc'));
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
