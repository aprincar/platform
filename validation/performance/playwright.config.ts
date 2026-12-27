import { defineConfig } from '@playwright/test';
const baseURL = 'http://127.0.0.1:4629';
export default defineConfig({
  testDir: '.',
  workers: 1,
  timeout: 900000,
  retries: 0,
  reporter: 'list',
  outputDir: '../../test-results/performance',
  webServer: {
    command: 'npm run preview -w @aprincar/app -- --host 127.0.0.1 --port 4629 --strictPort',
    cwd: process.cwd(),
    url: baseURL,
    reuseExistingServer: false,
  },
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    serviceWorkers: 'allow',
    launchOptions: { chromiumSandbox: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
  },
});
