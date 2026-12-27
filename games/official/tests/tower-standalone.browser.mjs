import assert from 'node:assert/strict';
import { assertNoPageErrors, startBrowserHarness } from './browser-harness.mjs';

const harness = await startBrowserHarness();
try {
  for (const [width, height] of [[320,568], [320,720], [390,844], [568,320], [820,1180], [1280,800]]) {
    const page = await harness.openGame('block-tower', { viewport: { width, height }, captureScene: true });
    try {
      const targets = await page.client.evaluate('window.__APRINCAR_GAME_STATE__.targets');
      const zone = targets.find(target => target.kind === 'stack-zone');
      const actions = targets.filter(target => target.kind === 'action');
      const sources = targets.filter(target => target.kind === 'drag-source');
      assert.ok(zone && actions.length === 2 && sources.length === 10, `${width}x${height}: all targets present`);
      const overlaps = (a,b) => Math.abs(a.x-b.x) < (a.w+b.w)/2 && Math.abs(a.y-b.y) < (a.h+b.h)/2;
      for (const action of actions) {
        assert.ok(!overlaps(zone, action), `${width}x${height}: tower overlaps ${action.value}`);
        assert.ok(action.w >= 48 && action.h >= 48, `${width}x${height}: action target below 48px`);
        for (const source of sources) assert.ok(!overlaps(source,action), `${width}x${height}: block overlaps action`);
      }
      for (const source of sources) assert.ok(!overlaps(source,zone), `${width}x${height}: block overlaps tower`);
      if (width === 320 && height === 568) {
        const counterOverlaps = await page.client.evaluate(`(() => {
          for (let i = 1; i <= 10; i++) document.querySelector('[aria-label="Adicionar bloco ' + i + ' à torre"]').click();
          const scene = window.__HEADER_TEST_SCENE__;
          const counter = scene.towerCounter.getBounds();
          return scene.blocks.some(block => {
            const r = block.container.getBounds();
            return r.left < counter.right && r.right > counter.left && r.top < counter.bottom && r.bottom > counter.top;
          });
        })()`);
        assert.equal(counterOverlaps, false, '320x568: block stack must not obscure its counter');
      }
      assertNoPageErrors(page);
    } finally { await page.close(); }
  }
  console.log('PASS: standalone tower targets remain separate');
} finally { await harness.close(); }
