import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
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
  test: {
    environment: 'node',
    include: ['packages/**/tests/**/*.test.ts', 'src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: './coverage',
      include: [
        'packages/*/src/**/*.ts',
        'src/store/tabHelpers.ts',
        'src/store/workspaceCache.ts',
      ],
      exclude: ['**/*.test.ts', '**/index.ts'],
    },
  },
});
