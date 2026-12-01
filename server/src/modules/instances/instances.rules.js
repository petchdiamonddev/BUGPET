// กฎของอินสแตนซ์ (ไม่แตะ DB เพื่อให้เทสต์ง่าย)
export const ACTIVE_STATUSES = ['STARTING', 'RUNNING'];

export const remainingMs = (instance, now = Date.now()) =>
  Math.max(0, instance.expiresAt.getTime() - now);

export const isExpired = (instance, now = Date.now()) => remainingMs(instance, now) === 0;

// ต่ออายุได้ไม่เกินเวลาตั้งต้นของด่าน 2 เท่า นับจากเวลาเริ่ม
export const maxExpiry = (instance, timeoutMin) =>
  new Date(instance.startedAt.getTime() + timeoutMin * 2 * 60_000);

export const extendedExpiry = (instance, timeoutMin, now = Date.now()) => {
  const wanted = Math.max(instance.expiresAt.getTime(), now) + timeoutMin * 60_000;
  return new Date(Math.min(wanted, maxExpiry(instance, timeoutMin).getTime()));
};

export const newSubdomain = (random) => `lab-${random}`;
