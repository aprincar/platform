import assert from 'node:assert/strict';
import { test } from 'node:test';
for (const file of ['playwright.config.ts', 'playwright.pwa.config.ts', 'playwright.cloudflare.config.ts']) {
  test(file + ' keeps Chromium sandboxed and never borrows a server', async () => {
    const { use, webServer } = (await import('../../' + file)).default;
    assert.equal(use.launchOptions?.chromiumSandbox, true);
    assert.ok(!use.launchOptions?.args?.includes('--no-sandbox'));
    for (const server of [webServer].flat()) assert.equal(server.reuseExistingServer, false);
  });
}
