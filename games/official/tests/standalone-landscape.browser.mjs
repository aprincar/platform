import assert from 'node:assert/strict';
import { assertNoPageErrors, startBrowserHarness } from './browser-harness.mjs';

const harness = await startBrowserHarness();
try {
  for (const slug of ['counting-animals', 'fruit-basket', 'block-tower', 'color-match', 'pattern-play', 'letter-hunt', 'write-a', 'paint-free', 'memory-animals', 'prewriting-trails', 'print-letters', 'cursive-letters', 'guided-painting']) {
    const page = await harness.openGame(slug, { captureScene: true, viewport: { width: 568, height: 320 } });
    try {
      const result = await page.client.evaluate(`(() => {
        const scene = window.__HEADER_TEST_SCENE__;
        const bounds = item => { const r = item.getBounds(); return { left:r.left, right:r.right, top:r.top, bottom:r.bottom }; };
        const canvas = document.querySelector('canvas').getBoundingClientRect();
        return { star:bounds(scene.starText), header:bounds(scene.headerBackground), canvas:{ width:canvas.width, height:canvas.height }, targets:window.__APRINCAR_GAME_STATE__.targets };
      })()`);
      assert.equal(result.canvas.width, 568, `${slug}: viewport width`);
      assert.equal(result.canvas.height, 320, `${slug}: viewport height`);
      assert.ok(result.star.top >= result.header.top && result.star.bottom <= result.header.bottom,
        `${slug}: star should stay within the header in compact landscape`);
      for (const target of result.targets) {
        const { x, y, w, h } = target;
        if (![x,y,w,h].every(Number.isFinite)) continue;
        const overlaps = result.star.left < x+w/2 && result.star.right > x-w/2 && result.star.top < y+h/2 && result.star.bottom > y-h/2;
        assert.ok(!overlaps, `${slug}: star overlaps ${target.kind}`);
      }
      assertNoPageErrors(page);
    } finally { await page.close(); }
  }
  // A live orientation change must put the progress indicator back in the
  // portrait footer, then return it to the header when landscape resumes.
  const rotated = await harness.openGame('block-tower', { captureScene: true, viewport: { width: 568, height: 320 } });
  try {
    const placement = async () => rotated.client.evaluate(`(() => {
      const s = window.__HEADER_TEST_SCENE__;
      const star = s.starText.getBounds();
      return { height:s.scale.height, starTop:star.top, headerBottom:s.headerBackground.getBounds().bottom };
    })()`);
    for (const [width, height, inHeader] of [[320,720,false], [568,320,true]]) {
      await rotated.client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      let result;
      for (let attempt = 0; attempt < 50; attempt += 1) {
        result = await placement();
        if (result.height === height) break;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.equal(result.height, height, 'canvas should resize after orientation change');
      assert.equal(result.starTop < result.headerBottom, inHeader, 'star uses the correct region after resizing');
    }
    assertNoPageErrors(rotated);
  } finally { await rotated.close(); }
  console.log('PASS: standalone compact landscape canvas and star placement');
} finally { await harness.close(); }
