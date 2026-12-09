import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setToken, refreshSession } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  // เปิดหน้าเว็บใหม่: ลองต่ออายุจาก cookie แล้วดึงข้อมูลผู้ใช้
  useEffect(() => {
    let off = false;
    refreshSession()
      .then((d) => !off && setUser(d.user))
      .catch(() => {})
      .finally(() => !off && setReady(true));
    return () => {
      off = true;
    };
  }, []);

  const login = useCallback(async (identifier, password) => {
    const r = await api('/auth/login', { method: 'POST', body: { identifier, password } });
    setToken(r.data.accessToken);
    setUser(r.data.user);
  }, []);

  const register = useCallback(async (username, email, password, acceptTerms = false) => {
    await api('/auth/register', { method: 'POST', body: { username, email, password, acceptTerms } });
    await login(username, password);
  }, [login]);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    setToken(null);
    setUser(null);
  }, []);

  const logoutAll = useCallback(async () => {
    await api('/auth/logout-all', { method: 'POST', body: {} });
    setToken(null);
    setUser(null);
  }, []);

  // อัปเดตคะแนนหลังส่ง flag ถูก
  const patchUser = useCallback((p) => setUser((u) => (u ? { ...u, ...p } : u)), []);

  return <Ctx.Provider value={{ user, ready, login, register, logout, logoutAll, patchUser }}>{children}</Ctx.Provider>;
}
