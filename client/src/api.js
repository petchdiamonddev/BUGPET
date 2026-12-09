// ตัวเรียก API: เก็บ access token ไว้ในหน่วยความจำ ส่วน refresh token อยู่ใน cookie httpOnly ที่ backend ตั้งให้
let accessToken = null;
let refreshing = null;

export const setToken = (t) => {
  accessToken = t;
};

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
    this.status = status;
    this.code = body?.code;
    this.data = body;
  }
}

const raw = async (path, { method = 'GET', body, token } = {}) => {
  const headers = {};
  const isFile = typeof Blob !== 'undefined' && body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = isFile ? body.type : 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: 'NETWORK', message: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบว่า backend เปิดอยู่' });
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json);
  return json;
};

// ต่ออายุ session ด้วย cookie ถ้าหลายคำขอล้มพร้อมกันให้ใช้การต่ออายุครั้งเดียว
export const refreshSession = () => {
  if (!refreshing) {
    refreshing = raw('/auth/refresh', { method: 'POST', body: {} })
      .then((r) => {
        accessToken = r.data.accessToken;
        return r.data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
};

export const api = async (path, opts = {}) => {
  try {
    return await raw(path, { ...opts, token: accessToken });
  } catch (e) {
    const skip = path.startsWith('/auth/login') || path.startsWith('/auth/refresh') || path.startsWith('/auth/register');
    if (e.status === 401 && !skip && accessToken) {
      await refreshSession();
      return raw(path, { ...opts, token: accessToken });
    }
    throw e;
  }
};

export const qs = (obj) => {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') p.set(k, v);
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};
