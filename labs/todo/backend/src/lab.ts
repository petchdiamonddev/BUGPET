import manifest from "../lab.manifest.json";

type SlotDef = { variants: string[]; title: string; vulnerability: string };

const parse = (raw?: string): Record<string, string> => {
  if (!raw || !raw.trim()) return {};
  const text = raw.trim();
  if (text.startsWith("{")) return JSON.parse(text);
  return Object.fromEntries(
    text.split(",").map((pair) => pair.split("=").map((s) => s.trim())),
  );
};

const load = (): Record<string, string> => {
  const requested = parse(process.env.LAB_CONFIG);
  const slots = manifest.slots as Record<string, SlotDef>;
  const active: Record<string, string> = {};
  for (const [slot, def] of Object.entries(slots)) {
    const variant = requested[slot] ?? "secure";
    if (!def.variants.includes(variant)) {
      throw new Error(
        `LAB_CONFIG ไม่ถูกต้อง: slot "${slot}" ไม่มี variant "${variant}" (ใช้ได้: ${def.variants.join(", ")})`,
      );
    }
    active[slot] = variant;
  }
  for (const slot of Object.keys(requested)) {
    if (!slots[slot]) {
      throw new Error(`LAB_CONFIG ไม่ถูกต้อง: ไม่มี slot "${slot}"`);
    }
  }
  return active;
};

const active = load();

export default {
  active,
  is: (slot: string, variant: string) => active[slot] === variant,
};
