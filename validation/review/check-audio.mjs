import { literacyDraft } from '../../games/official/src/challenges/literacy.mjs';
import { recordingChecklist } from '../../games/official/scripts/literacy-recordings.mjs';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { instructionReviewRows } from '../../games/official/scripts/instruction-inventory.mjs';
const [, , kit, output] = process.argv;
if (!kit || !output) throw Error('Use node validation/review/check-audio.mjs KIT NEW_DIRECTORY');
const literacy = process.argv[4] === '--literacy';
const url = pathToFileURL(resolve(kit, literacy ? 'ALFABETIZACAO.html' : 'OUVIR.html')).href;
const inventory = JSON.parse(
  readFileSync(join(kit, literacy ? 'recordings.json' : 'instrucoes.json')),
).recordings;
const expected = literacy ? recordingChecklist(literacyDraft) : instructionReviewRows();
const rows = inventory.filter((row) => row.kind !== 'phoneme-in-context');
assert.deepEqual(
  inventory.map((r) => [r.id, r.status, r.reviewedBy, r.license]),
  expected.map((r) => [r.id, 'pending', null, null]),
);
mkdirSync(output);
for (const [name, engine] of Object.entries({ chromium, webkit })) {
  const browser = await engine.launch(
    engine === chromium
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, chromiumSandbox: true }
      : {
          env: {
            ...process.env,
            LD_LIBRARY_PATH: process.env.WEBKIT_LIBRARY_PATH ?? process.env.LD_LIBRARY_PATH ?? '',
            LD_PRELOAD: process.env.WEBKIT_PRELOAD ?? process.env.LD_PRELOAD ?? '',
          },
        },
  );
  try {
    const page = await browser.newPage({ offline: true, hasTouch: true, serviceWorkers: 'block' });
    const errors = [];
    const local = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (req) => {
      if (
        engine === webkit &&
        req.resourceType() === 'image' &&
        /^blob:null\/[a-f0-9-]{36}$/.test(req.url())
      ) {
        local.push(req.resourceType());
        return;
      }
      if (req.url() !== url && !req.url().startsWith('data:')) errors.push(req.url().slice(0, 100));
    });
    await page.goto(url);
    const decoded = await page.evaluate(async () => {
      const ctx = new OfflineAudioContext(1, 22050, 22050);
      const results = [];
      for (const element of document.querySelectorAll('audio')) {
        const bytes = Uint8Array.from(atob(element.src.split(',')[1]), (c) => c.charCodeAt(0));
        const decoded = await ctx.decodeAudioData(bytes.buffer);
        const data = decoded.getChannelData(0);
        let peak = 0;
        let sum = 0;
        for (const sample of data) {
          sum += sample * sample;
          peak = Math.max(peak, Math.abs(sample));
        }
        results.push({
          id: element.getAttribute('aria-labelledby').replace(/^i(?=[a-f0-9]{32}$)/, ''),
          seconds: decoded.duration,
          channels: decoded.numberOfChannels,
          peak,
          rms: Math.sqrt(sum / data.length),
        });
      }
      return results;
    });
    writeFileSync(
      join(output, name + '.json'),
      JSON.stringify({ version: browser.version(), decoded }, null, 2),
      { flag: 'wx' },
    );
    assert.equal(decoded.length, rows.length);
    assert.equal(new Set(decoded.map((item) => item.id)).size, rows.length);
    for (const item of decoded) {
      const reference = rows.find((row) => row.id === item.id);
      assert(reference, item.id);
      assert.equal(item.channels, 1);
      assert.ok(item.peak > 0.001 && item.rms > 0 && Number.isFinite(item.rms), item.id);
      assert.ok(Math.abs(item.seconds - reference.duration) < 0.15, item.id);
    }
    const groups = page.locator('details');
    const count = await groups.count();
    assert.equal(count, literacy ? 6 : 14);
    if (literacy) {
      assert.equal(await page.locator('aside').count(), 6);
      assert.equal(await page.locator('img').count(), 18);
      await page.locator('details[open] summary').click();
    }
    for (const [width, height] of [
      [390, 844],
      [820, 1180],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      const group = groups.first();
      await group.locator('summary').tap();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({ path: join(output, name + '-' + width + '.png') });
      await group.locator('summary').tap();
    }
    for (const group of await groups.all()) {
      const title = group.locator('summary');
      await title.focus();
      await page.keyboard.press('Enter');
      const clip = group.locator('audio').first();
      await clip.evaluate(async (el) => {
        el.muted = true;
        await el.play();
      });
      await page.waitForFunction(
        () => document.querySelector('details[open] audio')?.currentTime > 0.05,
        undefined,
        { timeout: 10000 },
      );
      await clip.evaluate((el) => el.pause());
      await title.click();
    }
    if (literacy) {
      await page.locator('details').evaluateAll((groups) => groups.forEach((g) => (g.open = true)));
      await page.locator('img').evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
      for (const width of [320, 390, 820, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        assert(
          await page.locator('img').evaluateAll((images) => images.every((img) => img.naturalWidth > 0)),
        );
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.screenshot({ path: join(output, name + '-all-' + width + '.png'), fullPage: true });
      }
    }
    console.log('local blob resources', local);
    assert.deepEqual(errors, []);
    console.log(name, browser.version(), decoded.length, 'decoded,', count, 'playback checks');
  } finally {
    await browser.close();
  }
}
