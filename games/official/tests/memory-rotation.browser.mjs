import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const screenshotDirectory = process.env.APRINCAR_MEMORY_ROTATION_SCREENSHOTS;
const screenshot = async (page, name) => {
  if (screenshotDirectory) await page.screenshot({ path: path.join(screenshotDirectory, name) });
};

const html = await readFile(new URL('../games/memory-animals/game.html', import.meta.url));
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/game')) return res.writeHead(200, { 'content-type': 'text/html' }).end(html);
  res
    .writeHead(200, { 'content-type': 'text/html' })
    .end(
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{border:0;margin:0;width:100%;height:100%;display:block}</style><iframe title="Memória" src="/game"></iframe>',
    );
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  chromiumSandbox: true,
});
test.after(async () => {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
});

for (const level of [1, 4, 7, 10, 13, 16, 19, 22, 25]) {
  test(
    `preserves level ${level} and accessible cards during live rotation`,
    { timeout: 180000 },
    async () => {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(
        ({ level }) => {
          if (window.parent !== window) return;
          window.addEventListener(
            'DOMContentLoaded',
            () => {
              document.querySelector('iframe').addEventListener(
                'load',
                () => {
                  const channel = new MessageChannel();
                  channel.port1.onmessage = ({ data }) => {
                    if (!data?.requestId) return;
                    let payload = {};
                    if (data.type === 'session.start') payload = { sessionId: 'synthetic-session' };
                    if (data.type === 'storage.get') payload = { nextLevel: level };
                    if (data.type === 'evidence.submit')
                      payload = { accepted: true, evidenceId: data.requestId };
                    if (data.type === 'reward.request') payload = { granted: true };
                    if (data.type === 'storage.advanceLevel')
                      payload = { saved: true, nextLevel: data.payload.nextLevel };
                    channel.port1.postMessage({
                      type: 'host.response',
                      requestId: data.requestId,
                      ok: true,
                      payload,
                    });
                  };
                  channel.port1.start();
                  document
                    .querySelector('iframe')
                    .contentWindow.postMessage({ type: 'APRINCAR_CONNECT', protocolVersion: 1 }, '*', [
                      channel.port2,
                    ]);
                },
                { once: true },
              );
            },
            { once: true },
          );
        },
        { level },
      );
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        const frame = page.frameLocator('iframe');
        const iframe = await (await page.locator('iframe').elementHandle()).contentFrame();
        await iframe.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.inputReady);
        const state = () => iframe.evaluate(() => window.__APRINCAR_GAME_STATE__);
        const original = await state();
        assert.equal(original.level, level);
        const cards = original.challenge.cards;
        const firstIndex =
          level === 25
            ? Math.max(
                0,
                cards.findIndex(
                  (card, index) =>
                    index < 10 && cards.some((other, j) => j >= 10 && other.pairId === card.pairId),
                ),
              )
            : 0;
        const firstNumber = firstIndex + 1;
        const first = frame.getByRole('button', { name: `Carta ${firstNumber}, fechada` });
        await first.focus();
        await page.keyboard.press('Enter');
        await frame.getByRole('button', { name: new RegExp(`^Carta ${firstNumber}, aberta, `) }).waitFor();
        await screenshot(page, `before-${level}.png`);
        await page.setViewportSize({ width: 568, height: 320 });
        await iframe.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.viewport?.width === 568, null, {
          timeout: 10000,
        });
        assert.deepEqual((await state()).challenge.cards, cards);
        assert.equal((await state()).moves, 0);
        await frame.getByRole('button', { name: new RegExp(`^Carta ${firstNumber}, aberta, `) }).waitFor();
        const open = frame.getByRole('button', { name: new RegExp(`^Carta ${firstNumber}, aberta, `) });
        assert.equal(await open.evaluate((button) => button === document.activeElement), true);
        const cardBoxes = () =>
          iframe.evaluate(() =>
            Array.from(document.querySelectorAll('button[aria-label^="Carta "]'))
              .filter((button) => !button.hidden)
              .map((button) => {
                const rect = button.getBoundingClientRect();
                return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
              }),
          );
        const visibleCards = await cardBoxes();
        assert.ok(visibleCards.length > 0);
        const boxes = [];
        for (const box of visibleCards) {
          assert.ok(
            box.width >= 48 &&
              box.height >= 48 &&
              box.x >= 0 &&
              box.x + box.width <= 569 &&
              box.y >= 0 &&
              box.y + box.height <= 321,
          );
          for (const previous of boxes)
            assert.ok(
              box.x + box.width <= previous.x + 0.1 ||
                previous.x + previous.width <= box.x + 0.1 ||
                box.y + box.height <= previous.y + 0.1 ||
                previous.y + previous.height <= box.y + 0.1,
            );
          boxes.push(box);
        }
        const pair = cards.findIndex(
          (card, index) => index !== firstIndex && card.pairId === cards[firstIndex].pairId,
        );
        let target = frame.getByRole('button', { name: `Carta ${pair + 1}, fechada` });
        while (!(await target.isVisible()))
          await frame.getByRole('button', { name: 'Próximas cartas' }).click();
        const box = await target.boundingBox();
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await iframe.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.matchedPairs === 1);
        assert.equal((await state()).moves, 1);
        await screenshot(page, `after-landscape-${level}.png`);
        await page.setViewportSize({ width: 390, height: 844 });
        await iframe.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.viewport?.width === 390, null, {
          timeout: 10000,
        });
        assert.deepEqual((await state()).challenge.cards, cards);
        assert.equal((await state()).matchedPairs, 1);
        assert.equal((await state()).moves, 1);
        assert.deepEqual(errors, []);
        await screenshot(page, `after-portrait-${level}.png`);
        if (level === 25) {
          const one = cards.findIndex((card) => card.pairId !== cards[firstIndex].pairId);
          const two = cards.findIndex(
            (card) => card.pairId !== cards[firstIndex].pairId && card.pairId !== cards[one].pairId,
          );
          await frame.getByRole('button', { name: `Carta ${one + 1}, fechada` }).click();
          await frame.getByRole('button', { name: new RegExp(`^Carta ${one + 1}, aberta, `) }).waitFor();
          await frame.getByRole('button', { name: `Carta ${two + 1}, fechada` }).click();
          assert.equal((await state()).inputReady, false);
          await page.setViewportSize({ width: 568, height: 320 });
          await iframe.waitForFunction(
            () =>
              window.__APRINCAR_GAME_STATE__?.viewport?.width === 568 &&
              window.__APRINCAR_GAME_STATE__?.inputReady,
            null,
            { timeout: 10000 },
          );
          assert.equal((await state()).moves, 2);
          assert.equal((await state()).matchedPairs, 1);
          for (const viewport of [
            { width: 820, height: 1180 },
            { width: 1280, height: 800 },
            { width: 320, height: 720 },
          ]) {
            await page.setViewportSize(viewport);
            await iframe.waitForFunction(
              (width) => window.__APRINCAR_GAME_STATE__?.viewport?.width === width,
              viewport.width,
              { timeout: 10000 },
            );
            assert.deepEqual((await state()).challenge.cards, cards);
            assert.equal((await state()).matchedPairs, 1);
            const visible = await cardBoxes();
            assert.ok(visible.length > 0);
            for (const rect of visible) {
              assert.ok(
                rect.width >= 48 &&
                  rect.height >= 48 &&
                  rect.x >= 0 &&
                  rect.y >= 0 &&
                  rect.x + rect.width <= viewport.width + 1 &&
                  rect.y + rect.height <= viewport.height + 1,
              );
            }
            await screenshot(page, `after-${viewport.width}x${viewport.height}.png`);
          }
        }
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    },
  );
}
