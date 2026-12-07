// Unit tests (engine, format, data, AI, evals). Rules tests have their own config (vitest.rules.config.ts).
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path('./src'),
      'server-only': path('./node_modules/server-only/empty.js'), // Next swaps it the same way for server code
    },
  },
  test: {
    exclude: [...configDefaults.exclude, 'tests/rules/**', 'e2e/**', 'functions/lib/**', '.next/**'],
  },
});
