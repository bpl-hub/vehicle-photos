import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  // Shown as "เวอร์ชัน 15 ธ.ค. 10:40" in the field app menu ☰ (so the owner can tell phones apart).
  define: { __APP_BUILD__: JSON.stringify(new Date().toISOString()) },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1000,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        field: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin/index.html'),
        palace: resolve(__dirname, 'palace/index.html'),
      },
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
});
