import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      '@forge/bridge': path.resolve(root, 'src/lib/bridge.preview.js'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5177,
    strictPort: true,
  },
  build: {
    outDir: '/workspace/forge/video/work/preview-dist',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(root, 'preview-video.html'),
    },
  },
});
