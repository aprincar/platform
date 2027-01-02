import { defineConfig } from '@playwright/test';

const app = Number(process.env.APRINCAR_VIEWPORT_PORT ?? 26940);
export const hubURL = 'http://127.0.0.1:' + (app + 1);

export default defineConfig({
  testDir: '.',
  timeout: 180000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: '../../test-results/viewports',
  webServer: ['app', 'hub'].map((workspace, index) => ({
    command: `npm run preview -w @aprincar/${workspace} -- --host 127.0.0.1 --port ${app + index} --strictPort`,
    cwd: process.cwd(),
    url: 'http://127.0.0.1:' + (app + index),
    reuseExistingServer: false,
  })),
  use: {
    baseURL: 'http://127.0.0.1:' + app,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: { chromiumSandbox: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
      },
    },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
