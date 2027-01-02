import { defineConfig } from '@playwright/test';
import { resolvePorts } from './validation/checkpoint/ports.mjs';

const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const { appPort, hubPort } = resolvePorts([], process.env);

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  webServer: [
    {
      command: `npm --prefix apps/app run dev -- --strictPort --port=${appPort}`,
      port: appPort,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    // The App predev above generates both snapshots before either Vite server
    // is serving tests. Running Hub predev again would erase App's live assets.
    {
      command: `npm --ignore-scripts --prefix apps/hub run dev -- --strictPort --port=${hubPort}`,
      port: hubPort,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
  use: {
    baseURL: `http://localhost:${appPort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { ...(executablePath ? { executablePath } : {}), chromiumSandbox: true },
  },
});
