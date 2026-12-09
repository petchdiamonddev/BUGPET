// รหัสรูปประจำตัวที่เก็บใน User.avatar
//   p:<seed>:<hue>  ลายพิกเซลที่สร้างจากเลข seed และสี (ผู้ใช้ใหม่จะถูกสุ่มให้ตอนสมัคร)
//   img:<เวลา>      รูปที่ผู้ใช้อัปโหลด (เก็บใน AvatarImage ตัวเลขใช้ล้างแคชของเบราว์เซอร์)
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export const randomAvatar = (rand = Math.random) =>
  `p:${Math.floor(rand() * 1_000_000)}:${Math.floor(rand() * 360)}`;

export const imageAvatarCode = (now = Date.now()) => `img:${now}`;
export const isImageAvatar = (v) => /^img:\d{1,15}$/.test(v || '');
