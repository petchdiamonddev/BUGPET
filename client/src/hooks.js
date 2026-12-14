import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

// โหลดข้อมูลจาก API พร้อมสถานะ loading/error และ reload ได้
export function useFetch(path, deps = []) {
  const [state, setState] = useState({ data: null, meta: null, loading: true, error: null });
  const load = useCallback(() => {
    if (!path) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path)
      .then((r) => setState({ data: r.data, meta: r.meta ?? null, loading: false, error: null }))
      .catch((error) => setState({ data: null, meta: null, loading: false, error }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export const SITE_NAME = 'BUGPET';
// ตั้งชื่อแท็บ/หน้าให้แตกต่างกันทุกหน้า (WCAG 2.4.2) ส่ง null เพื่อใช้ชื่อเว็บเฉย ๆ
export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} — ${SITE_NAME}` : `${SITE_NAME} — ห้องแล็บฝึกความปลอดภัยเว็บ`;
  }, [title]);
}
