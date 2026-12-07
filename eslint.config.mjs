import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const framework = ['react', 'react-dom', 'react/*', 'next', 'next/*', 'next-intl', 'next-intl/*'];
const firebase = ['firebase', 'firebase/*', 'firebase-admin', 'firebase-admin/*', '@/lib/firebase*', '@/lib/data*'];
const ui = ['three', '@react-three/*', '@/three*', '@/ui*', '@/features*', '@/app*'];

const restrict = (groups, why) => ['error', { patterns: [{ group: groups, message: why }] }];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Module boundaries (ARCHITECTURE.md §3).
  {
    files: ['src/engine/**'],
    rules: { 'no-restricted-imports': restrict(['@/*', ...framework, ...firebase, ...ui], 'engine is pure: date-fns + relative imports only') },
  },
  {
    files: ['src/lib/ai/**'],
    ignores: ['src/lib/ai/provider.ts', 'src/lib/ai/*.server.ts'],
    rules: { 'no-restricted-imports': restrict([...framework, ...firebase, ...ui], 'lib/ai runs in browser, server and Functions: no React/Firebase') },
  },
  {
    files: ['src/three/**'],
    rules: { 'no-restricted-imports': restrict([...firebase, '@/features*'], 'three reads only its store and engine types') },
  },
  {
    files: ['src/features/**'],
    rules: { 'no-restricted-imports': restrict(['@/features/*/*'], 'import other features through their index only') },
  },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'functions/lib/**', 'assets-src/**', 'docs/**', 'coverage/**', 'reference/**']),
]);
