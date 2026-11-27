import { defineConfig } from 'vite';

// Relative base so the build works from any folder (CrazyGames requires relative paths).
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 2000
  },
  server: { host: true, port: 5173 }
});
