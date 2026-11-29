// ตั้งค่าจุดช่องโหว่ของ Lab ผ่าน env LAB_CONFIG
// รูปแบบ: JSON {"product_search":"sqli"} หรือ "product_search=sqli,checkout=price_tampering"
// slot ที่ไม่ระบุ = secure (ไม่มีช่องโหว่)
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const manifest = require("../lab.manifest.json");

const parse = (raw) => {
  if (!raw || !raw.trim()) return {};
  const text = raw.trim();
  if (text.startsWith("{")) return JSON.parse(text);
  return Object.fromEntries(
    text.split(",").map((pair) => pair.split("=").map((s) => s.trim())),
  );
};

const load = () => {
  const requested = parse(process.env.LAB_CONFIG);
  const active = {};
  for (const [slot, def] of Object.entries(manifest.slots)) {
    const variant = requested[slot] ?? "secure";
    if (!def.variants.includes(variant)) {
      throw new Error(
        `LAB_CONFIG ไม่ถูกต้อง: slot "${slot}" ไม่มี variant "${variant}" (ใช้ได้: ${def.variants.join(", ")})`,
      );
    }
    active[slot] = variant;
  }
  for (const slot of Object.keys(requested)) {
    if (!manifest.slots[slot]) {
      throw new Error(`LAB_CONFIG ไม่ถูกต้อง: ไม่มี slot "${slot}"`);
    }
  }
  return active;
};

const active = load();

export default {
  active,
  is: (slot, variant) => active[slot] === variant,
};
