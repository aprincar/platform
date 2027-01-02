import { defineConfig } from '@playwright/test';

const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;

export default defineConfig({
  testDir: './validation/pwa',
  timeout: 90_000,
  // A round takes 4 to 9 seconds to advance under software rendering.
  expect: { timeout: 15_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'test-results/pwa-report', open: 'never' }]],
  outputDir: 'test-results/pwa',
  webServer: {
    command: 'npm run preview -w @aprincar/app -- --host 127.0.0.1 --port 4183 --strictPort',
    url: 'http://127.0.0.1:4183',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  use: {
    launchOptions: { ...(executablePath ? { executablePath } : {}), chromiumSandbox: true },
    baseURL: 'http://127.0.0.1:4183',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
