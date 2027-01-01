import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const dir = '/docs/product/drafts/jornadas-iniciais/';
const allowed = new Map([
  [dir + 'preview.html', 'text/html'],
  [dir + 'preview.css', 'text/css'],
  [dir + 'preview.mjs', 'text/javascript'],
  [dir + 'jornadas.json', 'application/json'],
  ['/docs/product/drafts/oficina-matematica/preview.css', 'text/css'],
  ['/docs/product/drafts/brincar-juntos/preview.css', 'text/css'],
]);
for (const weight of [400, 700])
  for (const subset of ['latin', 'latin-ext'])
    allowed.set(`/apps/app/src/assets/fonts/poppins-${weight}-${subset}.woff2`, 'font/woff2');
const server = createServer(async (request, response) => {
  // The path comes from the list above, never from the request.
  const [path, type] = [...allowed].find(([name]) => name === request.url) ?? [];
  if (!path) return response.writeHead(404).end();
  try {
    response.writeHead(200, { 'content-type': type }).end(await readFile(resolve(root, '.' + path)));
  } catch {
    response.writeHead(500).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const url = origin + dir + 'preview.html';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  chromiumSandbox: true,
});
test.after(async () => {
  await browser.close();
  await new Promise((done) => server.close(done));
});

test('adulto examina as dez propostas e os convites da faixa sem persistência', async () => {
  const data = JSON.parse(await readFile(resolve(root, '.' + dir + 'jornadas.json'), 'utf8'));
  const page = await browser.newPage();
  const external = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(origin + '/')) external.push(request.url());
  });
  await page.goto(url);
  await page.locator('#band').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.querySelector('#band').disabled);
  assert.match(await page.locator('.notice').innerText(), /não disponível no aplicativo/i);
  for (const ageBand of ['4-5', '6-7']) {
    await page.locator('#band').selectOption(ageBand);
    const expected = data.tracks.filter((item) => item.ageBand === ageBand);
    assert.equal(await page.locator('#track option').count(), 5);
    assert.equal(await page.locator('#missions details').count(), ageBand === '4-5' ? 12 : 5);
    for (const item of expected) {
      await page.locator('#track').selectOption(item.id);
      assert.equal(await page.locator('#track-title').innerText(), item.title);
      const support = page.locator('#support');
      assert.equal(await support.inputValue(), 'modelar');
      for (const [mode, suggestion] of Object.entries(item.support)) {
        await support.selectOption(mode);
        assert.equal(await page.locator('#suggestion').innerText(), suggestion);
      }
      assert.equal(await page.locator('#contexts article').count(), 3);
      assert.equal(
        await page.locator('#contexts article p').first().innerText(),
        item.contexts[0].invitation,
      );
      assert.equal(
        await page.locator('#mission-title').innerText(),
        data.physicalMissions.find((mission) => mission.id === item.transferMissionId).title,
      );
      assert.equal(await page.locator('#accessibility').innerText(), item.accessibility);
    }
    const first = page.locator('#missions summary').first();
    await first.focus();
    await page.keyboard.press('Enter');
    assert.equal(
      await page
        .locator('#missions details')
        .first()
        .evaluate((el) => el.open),
      true,
    );
  }
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  assert.deepEqual(external, []);
  await page.close();
});

test('a interface permanece utilizável em cinco tamanhos e responde a toque', async () => {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    await page.goto(url);
    await page.waitForFunction(() => !document.querySelector('#band').disabled);
    await page.locator('#missions summary').first().tap();
    assert.equal(
      await page
        .locator('#missions details')
        .first()
        .evaluate((el) => el.open),
      true,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      true,
      `${width}x${height}: overflow`,
    );
    for (const locator of [
      page.locator('#band'),
      page.locator('#track'),
      page.locator('#support'),
      page.locator('#missions summary').first(),
    ]) {
      const box = await locator.boundingBox();
      assert.ok(
        box && box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1,
        `${width}x${height}: alvo fora da tela`,
      );
    }
    if (process.env.APRINCAR_PREVIEW_SCREENSHOTS) {
      await mkdir(process.env.APRINCAR_PREVIEW_SCREENSHOTS, { recursive: true });
      await page.screenshot({
        path: `${process.env.APRINCAR_PREVIEW_SCREENSHOTS}/jornadas-${width}x${height}.png`,
        fullPage: true,
      });
    }
    await page.close();
  }
});

test('falha ao carregar conteúdo não mostra propostas nem habilita seletores', async () => {
  const page = await browser.newPage();
  await page.route('**/jornadas.json', (route) => route.fulfill({ status: 503, body: '' }));
  await page.goto(url);
  await page.locator('#load-error').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#band').isDisabled(), true);
  assert.equal(await page.locator('#track').isDisabled(), true);
  assert.equal(await page.locator('#content').isVisible(), false);
  assert.equal(await page.locator('#missions').isVisible(), false);
  await page.close();
});

test('a valid theme clears a prior missing-mission error', async () => {
  const data = JSON.parse(await readFile(resolve(root, '.' + dir + 'jornadas.json'), 'utf8'));
  const invalidTrack = data.tracks.find((item) => item.ageBand === '4-5');
  invalidTrack.transferMissionId = 'missing-mission';
  const validTrack = data.tracks.find((item) => item.ageBand === '4-5' && item !== invalidTrack);
  const page = await browser.newPage();
  await page.route('**/jornadas.json', (route) => route.fulfill({ json: data }));
  await page.goto(url);
  await page.locator('#load-error').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#content').isVisible(), false);
  await page.locator('#track').selectOption(validTrack.id);
  assert.equal(await page.locator('#content').isVisible(), true);
  assert.equal(await page.locator('#track-title').innerText(), validTrack.title);
  assert.equal(await page.locator('#load-error').isVisible(), false);
  await page.locator('#track').selectOption(invalidTrack.id);
  assert.equal(await page.locator('#content').isVisible(), false);
  assert.equal(await page.locator('#load-error').isVisible(), true);
  await page.close();
});
