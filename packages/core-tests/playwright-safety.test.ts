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

test('Cloudflare validation generates the private literacy fixtures before serving', async () => {
  const file = 'playwright.cloudflare.config.ts';
  const { webServer } = (await import('../../' + file)).default;
  const command = webServer.find((server: { command: string }) =>
    server.command.includes('serve-cloudflare-validation.mjs'),
  )?.command;
  assert.match(
    command,
    /^node games\/official\/scripts\/build-literacy-preview\.mjs && node scripts\/serve-cloudflare-validation\.mjs$/,
  );
});
