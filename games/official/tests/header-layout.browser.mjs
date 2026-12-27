import assert from 'node:assert/strict';
import { assertNoPageErrors, startBrowserHarness } from './browser-harness.mjs';

const harness = await startBrowserHarness();
try {
  for (const [slug, width, height] of [
    ['letter-hunt', 320, 640], ['letter-hunt', 390, 844],
    ['letter-hunt', 568, 320], ['prewriting-trails', 500, 640], ['memory-animals', 820, 1180],
    ['counting-animals', 1280, 800], ['prewriting-trails', 320, 640],
  ]) {
    const page = await harness.openGame(slug, { captureScene: true, viewport: { width, height } });
    try {
      const geometry = await page.client.evaluate(`(() => {
        const s = window.__HEADER_TEST_SCENE__;
        const rect = item => { const r = item.getBounds(); return { left:r.left, right:r.right, top:r.top, bottom:r.bottom }; };
        const brand = s.children.list.find(child => child.getData?.('brandVersion') === 'approved-v1');
        return { title:rect(s.titleText), level:rect(s.levelText), brand:rect(brand), header:rect(s.headerBackground) };
      })()`);
      const overlaps = (a,b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      assert.ok(!overlaps(geometry.title, geometry.brand), `${slug} ${width}: title overlaps brand`);
      assert.ok(!overlaps(geometry.title, geometry.level), `${slug} ${width}: title overlaps level`);
      assert.ok(geometry.title.left >= 0 && geometry.title.right <= width, `${slug} ${width}: title outside viewport`);
      assert.ok(geometry.title.bottom <= geometry.header.bottom, `${slug} ${width}: title outside header`);
      const embeddedHeader = await page.client.evaluate(`window.AprincarLayout.metrics({ scale: { width: 320, height: 640 }, embeddedHud: true }).header.height`);
      assert.equal(embeddedHeader, 46, 'embedded HUD keeps its own layout');
      assertNoPageErrors(page);
    } finally { await page.close(); }
  }
  console.log('PASS: cabeçalhos standalone sem sobreposição em mobile, paisagem, tablet e desktop');
} finally { await harness.close(); }
