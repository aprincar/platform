import { defineConfig } from '@playwright/test';

const port = Number(process.env.APRINCAR_SCALE_PORT ?? 4189);
const baseURL = 'http://127.0.0.1:' + port;
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
export default defineConfig({
  testDir: './validation/scale',
  timeout: 240000,
  expect: { timeout: 20000 },
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results/scale/output',
  webServer: {
    command: `npm --ignore-scripts --prefix apps/app run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 45000,
  },
  use: { baseURL, screenshot: 'only-on-failure', reducedMotion: 'reduce' },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium', launchOptions: { chromiumSandbox: true, executablePath } },
    },
    { name: 'webkit', use: { browserName: 'webkit', hasTouch: true, isMobile: true } },
  ],
});
