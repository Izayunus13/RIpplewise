import { defineConfig } from '@playwright/test';

/**
 * E2E against the Firebase emulators (Auth + Firestore, project demo-ripplewise).
 * Runs its own production build on :3100 so it never collides with `next dev` on :3000.
 * NEXT_PUBLIC_USE_EMULATORS is inlined at build time, hence build + start inside emulators:exec.
 * Requires the Firebase CLI on PATH (same as `npm run test:rules`).
 */
const PORT = 3100;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts', // not *.spec.ts: vitest's default include would pick those up
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false, // tests share one emulator project and reset it in beforeEach
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'firefox', // installed locally; switch to chromium in CI if preferred
    viewport: { width: 390, height: 844 }, // phone layout: bottom nav + FAB
    locale: 'en-US',
    timezoneId: 'Asia/Jakarta',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `firebase emulators:exec --only auth,firestore --project demo-ripplewise "npm run build && npx next start -p ${PORT}"`,
    url: `http://localhost:${PORT}/en`,
    timeout: 600_000,
    reuseExistingServer: false,
    env: { NEXT_PUBLIC_USE_EMULATORS: '1' },
  },
});
