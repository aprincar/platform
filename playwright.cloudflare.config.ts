import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './validation/cloudflare',
  timeout: 90_000,
  workers: 1,
  reporter: 'list',
  outputDir: 'test-results/cloudflare',
  webServer: {
    command: 'node scripts/serve-cloudflare-validation.mjs',
    url: 'http://127.0.0.1:4185',
    reuseExistingServer: false,
    timeout: 30_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4185',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
