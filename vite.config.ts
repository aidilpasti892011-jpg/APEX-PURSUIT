import { defineConfig } from 'vite';

// base './' membuat hasil build bisa dibuka dari folder mana pun,
// dan nanti dibutuhkan Capacitor (Tahap 10).
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
  },
  server: {
    host: true,
  },
});
