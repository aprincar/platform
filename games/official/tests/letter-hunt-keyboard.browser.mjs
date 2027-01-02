import assert from 'node:assert/strict';
import { startBrowserHarness, waitFor, waitForInputReady } from './browser-harness.mjs';

const harness = await startBrowserHarness();
try {
  const page = await harness.openGame('letter-hunt');
  try {
    const state = await page.state();
    const labels = await page.client.evaluate(`Array.from(document.querySelectorAll('[aria-label="Opções de letras e símbolos"] button'), b => b.getAttribute('aria-label'))`);
    assert.deepEqual(labels, state.challenge.options.map(option => `Escolher ${option}`));
    const wrong = state.challenge.options.find(option => option !== state.challenge.answer);
    await page.client.evaluate(`Array.from(document.querySelectorAll('[aria-label="Opções de letras e símbolos"] button')).find(b => b.getAttribute('aria-label') === ${JSON.stringify('Escolher ')} + ${JSON.stringify(wrong)}).focus()`);
    await page.client.send('Page.bringToFront');
    await page.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await page.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await waitFor(async () => (await page.host()).events.some(event => event.type === 'evidence.submit' && event.payload.result === 'failure'), { label: 'keyboard failure' });
    await waitForInputReady(page);
    await page.client.evaluate(`Array.from(document.querySelectorAll('[aria-label="Opções de letras e símbolos"] button')).find(b => b.getAttribute('aria-label') === ${JSON.stringify('Escolher ')} + ${JSON.stringify(state.challenge.answer)}).focus()`);
    await page.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    await page.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    await waitFor(async () => (await page.host()).events.some(event => event.type === 'evidence.submit' && event.payload.result === 'success'), { label: 'keyboard success' });
    console.log('PASS: opções acessíveis, Enter incorreto e Space correto');
  } finally { await page.close(); }
} finally { await harness.close(); }
