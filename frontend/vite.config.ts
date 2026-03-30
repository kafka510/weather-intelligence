import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],

  // ── Production build ──────────────────────────────────────────
  // Output goes into backend/static/frontend/ so Django serves it.
  // base must match STATIC_URL + subfolder so asset paths resolve correctly.
  base: '/static/frontend/',
  build: {
    outDir: '../backend/static/frontend',
    emptyOutDir: true,
  },

  // ── Dev server (npm run dev) — still works for development ───
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
});
