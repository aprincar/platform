import { defineConfig } from '@playwright/test';
const port = process.env.APRINCAR_RESTART_PORT ?? '4632';
if (!/^\d{4,5}$/.test(port) || Number(port) > 65535 || Number(port) < 1024)
  throw new Error('Invalid restart port');
const baseURL = 'http://127.0.0.1:' + port;
export default defineConfig({
  testDir: '.',
  workers: 1,
  timeout: 900000,
  retries: 0,
  reporter: 'list',
  outputDir: '../../test-results/restart',
  webServer: {
    command: 'npm run preview -w @aprincar/app -- --host 127.0.0.1 --port ' + port + ' --strictPort',
    cwd: process.cwd(),
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  use: { baseURL },
});
