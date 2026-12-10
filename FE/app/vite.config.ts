import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// FE port 5273, BE 127.0.0.1:4001 (xem .devin/skills/opsmkt).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5273,
    proxy: { '/api': { target: process.env.BE_PROXY_TARGET || 'http://127.0.0.1:4001', changeOrigin: true } },
  },
});
