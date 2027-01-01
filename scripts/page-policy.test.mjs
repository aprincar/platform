import test from 'node:test';
import assert from 'node:assert/strict';
import { pagePolicy, pagePolicyPlugin } from './page-policy.mjs';

test('pages carry the same restrictions as the Worker, before any script', async () => {
  const app = await pagePolicy('/app/index.html');
  for (const rule of ["default-src 'none'", "connect-src 'self'", "frame-src 'none'", "object-src 'none'"])
    assert.ok(app.includes(rule), rule);
  assert.ok(!app.includes('frame-ancestors'));
  assert.ok(!(await pagePolicy('/hub/index.html')).includes("script-src 'self' 'unsafe-inline'"));
  for (const old of [
    '',
    '\n    <meta http-equiv="Content-Security-Policy" content="frame-src \'none\'" />',
  ]) {
    const html = await pagePolicyPlugin('/app/index.html').transformIndexHtml(
      `<head><meta charset="UTF-8" />${old}<script src="a.js"></script></head>`,
    );
    assert.equal(html.match(/Content-Security-Policy/g).length, 1);
    assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'));
  }
});
