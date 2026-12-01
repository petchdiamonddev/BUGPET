import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// ตอน dev ส่งทุกคำขอ /api ไปที่ backend เพื่อให้ cookie refresh token เป็น origin เดียวกัน
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.API_URL || 'http://localhost:3000', changeOrigin: true } },
  },
});
