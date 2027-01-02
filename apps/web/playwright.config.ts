import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // Drops and recreates the test database and restarts the test API before every run.
  globalSetup: './e2e/global-setup.ts',
  // The tests run against the real stack. Some steps legitimately take several seconds on a laptop
  // (BCrypt at strength 12, the resume analyzer, Vite compiling a page on first visit), so the
  // assertion timeout is 15 s. It only bounds how long a check polls; passing tests are not slower.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Tests create their own accounts, so they can run side by side. Half the CPUs leaves room for
  // the API, the database and the dev server, which are on the same machine.
  fullyParallel: true,
  workers: '50%',
  // In CI an HTML report is written too, so a failed run can be uploaded and opened.
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]]
    : [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /features\.spec\.ts/ },
    {
      // Switches features off and on for everyone, so it runs alone, after all the others.
      // Run it by itself with: pnpm exec playwright test --project=features --no-deps
      name: 'features',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /features\.spec\.ts/,
      dependencies: ['chromium'],
    },
  ],
  webServer: {
    // The tests use their own web port and API (docker compose --profile e2e), so they never
    // touch the development data on 5173 and 8080.
    command: 'pnpm dev --port 5174 --strictPort',
    env: { API_PROXY: 'http://localhost:8081' },
    url: 'http://localhost:5174',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
