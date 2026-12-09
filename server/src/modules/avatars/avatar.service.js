import sharp from 'sharp';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/errors.js';
import { imageAvatarCode } from './avatar.rules.js';

const SIZE = 256;

// ถอดรหัสและวาดรูปใหม่ทั้งหมด: ได้ webp 256x256 ที่ไม่มี metadata (EXIF/GPS) และไม่เก็บไฟล์ต้นฉบับของผู้ใช้
export async function processAvatar(buffer) {
  try {
    return await sharp(buffer, { limitInputPixels: 16_000_000, failOn: 'error' })
      .rotate()
      .resize(SIZE, SIZE, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new AppError(400, 'INVALID_IMAGE', 'ไฟล์รูปไม่ถูกต้องหรือเสียหาย ใช้ PNG, JPEG หรือ WebP');
  }
}

export const avatarService = {
  async upload(userId, buffer) {
    if (!buffer?.length) throw new AppError(400, 'INVALID_IMAGE', 'ไม่พบไฟล์รูป');
    const data = await processAvatar(buffer);
    const code = imageAvatarCode();
    await prisma.$transaction([
      prisma.avatarImage.upsert({
        where: { userId },
        create: { userId, data },
        update: { data },
      }),
      prisma.user.update({ where: { id: userId }, data: { avatar: code } }),
    ]);
    return code;
  },

  // ลบรูปที่อัปโหลด กลับไปใช้ลายที่ระบบสุ่มให้ตอนสร้างบัญชี
  async remove(userId) {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { avatarGenerated: true } });
    await prisma.$transaction([
      prisma.avatarImage.deleteMany({ where: { userId } }),
      prisma.user.update({ where: { id: userId }, data: { avatar: u?.avatarGenerated ?? null } }),
    ]);
    return u?.avatarGenerated ?? null;
  },

  async get(userId) {
    return prisma.avatarImage.findUnique({ where: { userId }, select: { data: true } });
  },
};
