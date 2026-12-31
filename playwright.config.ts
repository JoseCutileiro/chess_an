import { defineConfig, devices } from '@playwright/test';

const PORT = 4183;

/** Runs against the production build, with the real Stockfish engine. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Every page runs its own engine, so leave cores free to keep timings realistic.
  workers: 4,
  // When the app itself is broken every test times out; three failures say enough.
  maxFailures: 3,
  timeout: 60_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } }, grep: /@cross/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } }, grep: /@cross/ },
    { name: 'iphone', use: { ...devices['iPhone 14'] }, grep: /@cross/ },
    { name: 'android', use: { ...devices['Pixel 7'] }, grep: /@cross/ },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
