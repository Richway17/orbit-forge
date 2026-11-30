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
  build: {
    outDir: '/workspace/forge/shots/v9/preview',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(root, 'preview-v4.html'),
    },
  },
});
