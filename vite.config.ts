import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@lefdef/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@lefdef/parser': path.resolve(__dirname, 'packages/parser/src/index.ts'),
      '@lefdef/drc': path.resolve(__dirname, 'packages/drc/src/index.ts'),
      '@lefdef/exporters': path.resolve(__dirname, 'packages/exporters/src/index.ts'),
      '@lefdef/renderer': path.resolve(__dirname, 'packages/renderer/src/index.ts'),
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
  },
});
