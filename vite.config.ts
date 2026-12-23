import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: '/vancrime/',
  plugins: [react()],
  build: {
    // Never fold a data file into the JavaScript.
    assetsInlineLimit: 0,
    outDir: mode === 'naive' ? 'dist-naive' : 'dist',
  },
  worker: { format: 'es' as const },
  resolve: {
    // `vite build --mode naive` makes the comparison page for docs/performance.md:
    // the same screen, with plain objects filtered on the main thread.
    alias:
      mode === 'naive'
        ? [{ find: /^\.\/engine$/, replacement: fileURLToPath(new URL('bench/naive-engine.ts', import.meta.url)) }]
        : [],
  },
  test: { include: ['test/**/*.test.ts'], testTimeout: 120_000 },
}));
