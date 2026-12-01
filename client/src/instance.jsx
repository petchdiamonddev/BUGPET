import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';
import { useAuth } from './auth.jsx';

const Ctx = createContext(null);
export const useInstance = () => useContext(Ctx);

// เหลือกี่วินาที คิดจากเวลาหมดอายุ เพื่อให้เครื่องที่นาฬิกาเดินไม่ตรงก็ยังใกล้เคียง
export const secLeft = (inst, now) => Math.max(0, Math.floor((new Date(inst.expiresAt).getTime() - now) / 1000));
export const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function InstanceProvider({ children }) {
  const { user } = useAuth();
  const [instance, setInstance] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    if (!user) return setInstance(null);
    try {
      const r = await api('/instances/me');
      setInstance(r.data);
    } catch {
      // ดึงสถานะไม่ได้ก็ปล่อยค่าเดิม
    }
  }, [user?.id]);

  useEffect(() => {
    refresh();
    if (!user) return undefined;
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, [refresh]);

  // เดินนาฬิกาเฉพาะตอนมีด่านรัน
  useEffect(() => {
    if (!instance) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [instance?.id]);

  // หมดเวลาแล้วให้ถามเซิร์ฟเวอร์อีกครั้ง (มันจะปิดด่านและตอบว่าไม่มี)
  const left = instance ? secLeft(instance, now) : 0;
  useEffect(() => {
    if (instance && left === 0) refresh();
  }, [instance?.id, left === 0]);

  const start = async (labId) => {
    const r = await api(`/instances/start/${labId}`, { method: 'POST' });
    setInstance(r.data);
    return r.data;
  };
  const stop = async () => {
    await api('/instances/me', { method: 'DELETE' });
    setInstance(null);
  };
  const extend = async () => {
    const r = await api('/instances/me/extend', { method: 'POST' });
    setInstance(r.data);
  };

  return <Ctx.Provider value={{ instance, left, start, stop, extend, refresh }}>{children}</Ctx.Provider>;
}
