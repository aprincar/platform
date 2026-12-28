import { defineConfig } from '@playwright/test';

const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const appPort = Number(process.env.APRINCAR_E2E_APP_PORT ?? 4173);
const hubPort = Number(process.env.APRINCAR_E2E_HUB_PORT ?? 4174);
if (
  !Number.isInteger(appPort) ||
  appPort < 1024 ||
  appPort > 65535 ||
  !Number.isInteger(hubPort) ||
  hubPort < 1024 ||
  hubPort > 65535 ||
  appPort === hubPort
)
  throw new Error('Aprincar E2E ports must be distinct TCP ports between 1024 and 65535');

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  webServer: [
    {
      command: `npm --prefix apps/app run dev -- --host 127.0.0.1 --port ${appPort} --strictPort`,
      port: appPort,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    // The App predev above generates both snapshots before either Vite server
    // is serving tests. Running Hub predev again would erase App's live assets.
    {
      command: `npm --ignore-scripts --prefix apps/hub run dev -- --host 127.0.0.1 --port ${hubPort} --strictPort`,
      port: hubPort,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
  use: {
    baseURL: `http://127.0.0.1:${appPort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { ...(executablePath ? { executablePath } : {}), chromiumSandbox: true },
  },
});
