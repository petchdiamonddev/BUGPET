import { badRequest } from '../../utils/errors.js';

const KEY = /^[a-z][a-z0-9_]{0,31}$/;
const VARIANT = /^[a-z][a-z0-9_]{0,31}$/;

/**
 * ตรวจ catalog ของช่องโหว่ {slot: [variant, ...]} ทุก slot ต้องมี "secure" (ไม่มีช่องโหว่)
 */
export const validateSlots = (slots) => {
  if (slots == null || typeof slots !== 'object' || Array.isArray(slots)) {
    throw badRequest('รูปแบบ slots ไม่ถูกต้อง', 'INVALID_SLOTS');
  }
  const entries = Object.entries(slots);
  if (entries.length > 12) throw badRequest('ใส่ slot ได้ไม่เกิน 12 ช่อง', 'INVALID_SLOTS');
  for (const [slot, variants] of entries) {
    if (!KEY.test(slot)) throw badRequest(`ชื่อ slot "${slot}" ไม่ถูกต้อง`, 'INVALID_SLOTS');
    if (!Array.isArray(variants) || variants.length < 1 || variants.length > 8) {
      throw badRequest(`slot "${slot}" ต้องมี 1-8 ตัวเลือก`, 'INVALID_SLOTS');
    }
    for (const v of variants) {
      if (typeof v !== 'string' || !VARIANT.test(v)) {
        throw badRequest(`ตัวเลือก "${v}" ใน slot "${slot}" ไม่ถูกต้อง`, 'INVALID_SLOTS');
      }
    }
    if (!variants.includes('secure')) {
      throw badRequest(`slot "${slot}" ต้องมีตัวเลือก secure`, 'INVALID_SLOTS');
    }
  }
  return slots;
};

/**
 * ตรวจค่าที่เลือกกับ catalog แล้วคืนค่าครบทุก slot (ที่ไม่ได้เลือก = secure)
 */
export const resolveConfig = (slots, config) => {
  validateSlots(slots ?? {});
  const chosen = config ?? {};
  if (typeof chosen !== 'object' || Array.isArray(chosen)) {
    throw badRequest('รูปแบบ config ไม่ถูกต้อง', 'INVALID_CONFIG');
  }
  for (const slot of Object.keys(chosen)) {
    if (!(slot in slots)) throw badRequest(`ไม่มี slot "${slot}" ในด่านนี้`, 'INVALID_CONFIG');
  }
  const out = {};
  for (const [slot, variants] of Object.entries(slots)) {
    const v = chosen[slot] ?? 'secure';
    if (!variants.includes(v)) {
      throw badRequest(`slot "${slot}" ไม่มีตัวเลือก "${v}" (ใช้ได้: ${variants.join(', ')})`, 'INVALID_CONFIG');
    }
    out[slot] = v;
  }
  return out;
};

// รูปแบบที่แล็บอ่าน: "search=sqli,jwt=secure"
export const toLabConfig = (resolved) =>
  Object.entries(resolved).map(([k, v]) => `${k}=${v}`).join(',');
