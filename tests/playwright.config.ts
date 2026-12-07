import { defineConfig } from '@playwright/test';

// Tests are pure HTTP/API assertions driven by the Playwright runner (no browser needed).
// Serial on purpose: the legacy fixtures written by step 3 are read by steps 4-8.
export default defineConfig({
  testDir: './specs',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: [['list']],
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:3000' },
});
