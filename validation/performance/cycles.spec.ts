import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { loadavg, availableParallelism } from 'node:os';
import { completeOnboarding, openGame, waitForGameInput } from '../../e2e/helpers';

const quantile = (values: number[], fraction: number) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1]!;
const median = (values: number[]) => quantile(values, 0.5);
const p95 = (values: number[]) => quantile(values, 0.95);

test('20 openings of locally prepared Memory with a real keyboard action and clean exit', async ({
  browser,
  page,
  context,
}, info) => {
  const id = 'aprincar.memory-animals';
  const title = 'Memória dos Bichos';
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const machine = {
    revision,
    engine: browser.version(),
    viewport: page.viewportSize(),
    cpus: availableParallelism(),
    load: loadavg(),
  };
  const samples: {
    cycle: number;
    readyMs: number;
    feedbackMs: number;
    frameP95Ms: number;
    load: number[];
    counters: Record<string, number>;
  }[] = [];
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await completeOnboarding(page, 'Teste', 5);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const games = page.getByRole('link', { name: 'Jogos', exact: true });
  await games.click();
  const card = page.locator('[data-game-id="' + id + '"]');
  await card.getByRole('button', { name: 'Biblioteca' }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(card.getByText('Offline pronto')).toBeVisible();
  await context.setOffline(true);
  // Store only time deltas and counts on the isolated synthetic page. Both
  // clocks are converted to absolute time before comparing across documents.
  await page.addInitScript(() => {
    const perf = window as Window & { measurement?: { click?: number; ready?: number } };
    const timings: { click?: number; ready?: number } = {};
    perf.measurement = timings;
    if (window === top) {
      document.addEventListener(
        'click',
        (event) => {
          if ((event.target as Element)?.closest('[data-game-id="aprincar.memory-animals"] a'))
            timings.click = performance.timeOrigin + event.timeStamp;
        },
        true,
      );
    } else {
      function poll() {
        if (
          window.__APRINCAR_GAME_STATE__?.inputReady &&
          document.querySelector('button[aria-label^="Carta 1,"]')?.getBoundingClientRect().width
        ) {
          timings.ready = performance.timeOrigin + performance.now();
        } else requestAnimationFrame(poll);
      }
      requestAnimationFrame(poll);
    }
  });
  await page.reload();
  await expect(card.getByText('Offline pronto')).toBeVisible();
  const counters = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    return Object.fromEntries(
      metrics
        .filter((x) =>
          ['JSHeapUsedSize', 'Nodes', 'Frames', 'Documents', 'JSEventListeners'].includes(x.name),
        )
        .map((x) => [x.name, x.value]),
    );
  };
  const intervals: number[] = [];
  for (let n = 1; n <= 20; n++) {
    const { frame, iframe } = await openGame(page, id, title);
    await waitForGameInput(frame);
    await frame.waitForFunction(() => Boolean((window as any).measurement?.ready));
    const started = await page.evaluate(() => (window as any).measurement.click as number);
    const ready = await frame.evaluate(() => (window as any).measurement.ready as number);
    expect(ready - started).toBeGreaterThanOrEqual(0);
    const first = frame.getByRole('button', { name: 'Carta 1, fechada', exact: true });
    await first.focus();
    await frame.evaluate(() => {
      const button = document.activeElement!;
      button.addEventListener(
        'keydown',
        (event) => {
          const t = event.timeStamp;
          const observation = new MutationObserver(() => {
            if (button.getAttribute('aria-pressed') === 'true') {
              (window as any).feedback = performance.now() - t;
              observation.disconnect();
            }
          });
          observation.observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
        },
        { once: true },
      );
    });
    await page.keyboard.press('Space');
    await expect(frame.getByRole('button', { name: /Carta 1, aberta,/ })).toBeVisible();
    const feedbackMs = await frame.evaluate(() => (window as any).feedback as number);
    expect(Number.isFinite(feedbackMs)).toBe(true);
    const frames = await frame.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const times: number[] = [];
          function tick(t: number) {
            times.push(t);
            if (times.length < 31) requestAnimationFrame(tick);
            else resolve(times.slice(1).map((v, i) => v - times[i]!));
          }
          requestAnimationFrame(tick);
        }),
    );
    intervals.push(...frames);
    await page.getByRole('button', { name: 'Sair do jogo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar' }).click();
    await expect(iframe).toHaveCount(0);
    await expect.poll(() => page.frames().length).toBe(1);
    await games.click();
    await expect(card.getByText('Offline pronto')).toBeVisible();
    const sample = {
      cycle: n,
      readyMs: ready - started,
      feedbackMs,
      frameP95Ms: p95(frames),
      load: loadavg(),
      counters: await counters(),
    };
    samples.push(sample);
    console.log(JSON.stringify(sample));
    writeFileSync(info.outputPath('cycles.json'), JSON.stringify({ machine, samples, intervals }, null, 2));
  }
  const values = (key: string) => samples.map((s) => s.counters[key]!);
  const deltas = Object.fromEntries(
    Object.keys(samples[0]!.counters).map((key) => [
      key,
      median(values(key).slice(-5)) - median(values(key).slice(0, 5)),
    ]),
  );
  const result = {
    readyP95Ms: p95(samples.map((s) => s.readyMs)),
    feedbackMaxMs: Math.max(...samples.map((s) => s.feedbackMs)),
    frameP95Ms: p95(intervals),
    deltas,
  };
  console.log('Summary', JSON.stringify(result));
  writeFileSync(info.outputPath('summary.json'), JSON.stringify({ machine, result }, null, 2));
  expect.soft(result.readyP95Ms).toBeLessThanOrEqual(2000);
  expect.soft(result.feedbackMaxMs).toBeLessThanOrEqual(100);
  expect.soft(result.frameP95Ms).toBeLessThanOrEqual(33);
  expect.soft(deltas.Frames).toBeLessThanOrEqual(0);
  expect.soft(deltas.Documents).toBeLessThanOrEqual(0);
  expect.soft(deltas.JSEventListeners).toBeLessThanOrEqual(0);
  expect.soft(deltas.Nodes).toBeLessThanOrEqual(0);
});
