import { defineConfig } from '@playwright/test';

const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;

export default defineConfig({
  testDir: './validation/cloudflare',
  timeout: 90_000,
  // A round takes 4 to 9 seconds to advance under software rendering.
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: 'list',
  outputDir: 'test-results/cloudflare',
  webServer: [
    {
      command:
        'node games/official/scripts/build-literacy-preview.mjs && node scripts/serve-cloudflare-validation.mjs',
      url: 'http://127.0.0.1:4185',
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command:
        'vite --config validation/cloudflare/host.vite.config.ts --host 127.0.0.1 --port 4186 --strictPort',
      url: 'http://127.0.0.1:4186/validation/cloudflare/host.html',
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
  use: {
    launchOptions: { ...(executablePath ? { executablePath } : {}), chromiumSandbox: true },
    baseURL: 'http://127.0.0.1:4185',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
