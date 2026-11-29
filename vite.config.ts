import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the same build works locally and on GitHub Pages
  // (project site at /pig-bath-game/ or any subpath).
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5188,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4188,
    strictPort: true,
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
