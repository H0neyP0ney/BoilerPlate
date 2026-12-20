import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: true, port: 5185 },
  build: {
    outDir: 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
  },
});
