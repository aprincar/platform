import { createRequire } from 'node:module';
import { expect, test, type BrowserContext, type Frame, type Locator } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism, loadavg, platform, release } from 'node:os';
import { completeOnboarding, waitForGameInput } from '../../e2e/helpers';

const visits = 8;
const profiles = [
  { name: 'celular', width: 390, height: 844, touch: true },
  { name: 'tablet', width: 768, height: 1024, touch: true },
  { name: 'desktop', width: 1280, height: 720, touch: false },
];
const p75 = (values: number[]) => [...values].sort((a, b) => a - b)[Math.ceil(0.75 * values.length) - 1]!;
const limits = { lcpMs: 2500, inpMs: 200, cls: 0.1 };

test.use({
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    chromiumSandbox: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  },
});

type Shift = PerformanceEntry & { hadRecentInput: boolean; value: number };
type Probe = Window & {
  readTimings: () => {
    lcpMs: number | null;
    cls: number;
    firstInputMs: number | null;
    interactionsMs: number[];
    inpMs: number;
  };
};

// Injected by the test into the host and each frame before application code.
function observeTimings() {
  const entries: PerformanceEntry[] = [];
  const observers = ['largest-contentful-paint', 'layout-shift', 'event', 'first-input'].map((type) => {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) throw new Error('Unsupported: ' + type);
    const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()));
    observer.observe({ type, buffered: true, ...(type === 'event' ? { durationThreshold: 16 } : {}) });
    return observer;
  });
  (window as unknown as Probe).readTimings = () => {
    for (const observer of observers) entries.push(...observer.takeRecords());
    let lcpMs: number | null = null;
    let firstInputMs: number | null = null;
    let start = 0;
    let last = 0;
    let session = 0;
    let cls = 0;
    const latencies = new Map<number, number>();
    for (const entry of entries.sort((a, b) => a.startTime - b.startTime)) {
      const at = entry.startTime;
      if (entry.entryType === 'largest-contentful-paint') lcpMs = at;
      if (entry.entryType === 'layout-shift' && !(entry as Shift).hadRecentInput) {
        if (!session || at - last >= 1000 || at - start >= 5000) {
          start = at;
          session = 0;
        }
        last = at;
        session += (entry as Shift).value;
        cls = Math.max(cls, session);
      }
      if (entry.entryType === 'first-input') firstInputMs = entry.duration;
      if (entry.entryType === 'event' || entry.entryType === 'first-input') {
        const id = (entry as PerformanceEventTiming & { interactionId: number }).interactionId;
        if (id) latencies.set(id, Math.max(latencies.get(id) ?? 0, entry.duration));
      }
    }
    // Short flow (<50 interactions). Keep a conservative floor for events
    // below the Event Timing reporting threshold, never infer a zero INP.
    const interactionsMs = [...latencies.values()];
    return {
      lcpMs,
      cls,
      firstInputMs,
      interactionsMs,
      inpMs: Math.max(16, firstInputMs ?? 0, ...interactionsMs),
    };
  };
}

async function settle(frame: Frame) {
  await frame.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
}

async function read(frame: Frame) {
  await settle(frame);
  const metrics = await frame.evaluate(() => (window as unknown as Probe).readTimings());
  // Mobile emulation can omit First Input Timing for an individual iframe
  // even when Event Timing records the real interaction. Keep requiring
  // observed interaction data so a missing first-input is never treated as 0.
  expect(metrics.firstInputMs !== null || metrics.interactionsMs.length > 0).toBe(true);
  return metrics;
}

for (const profile of profiles) {
  test('vitals ' + profile.name, async ({ browser, baseURL }, info) => {
    if (!baseURL || new URL(baseURL).hostname !== '127.0.0.1') throw new Error('Local preview required');
    let blocked = 0;
    async function localOnly(context: BrowserContext) {
      await context.route('**/*', (route) => {
        if (new URL(route.request().url()).origin === baseURL) return route.continue();
        blocked++;
        return route.abort('blockedbyclient');
      });
      await context.routeWebSocket('**/*', (socket) => {
        blocked++;
        return socket.close();
      });
    }

    const options = {
      baseURL,
      viewport: { width: profile.width, height: profile.height },
      isMobile: profile.touch,
      hasTouch: profile.touch,
      deviceScaleFactor: 1,
      serviceWorkers: 'block' as const,
    };
    const setup = await browser.newContext(options);
    await localOnly(setup);
    await completeOnboarding(await setup.newPage(), 'Teste', 5);
    const storageState = await setup.storageState({ indexedDB: true });
    await setup.close();
    const environment = {
      revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      chrome: browser.version(),
      playwright: createRequire(import.meta.url)('@playwright/test/package.json').version,
      node: process.version,
      system: platform() + ' ' + release(),
      cpus: availableParallelism(),
      sandbox: true,
      httpCache: false,
      ...options,
    };
    const samples = [];
    const press = (control: Locator) => (profile.touch ? control.tap() : control.click());
    // The extra run captures the same surfaces without adding screenshot
    // overhead to any visit used for the percentile.
    for (let index = 0; index <= visits; index++) {
      const capture = index === visits;
      const context = await browser.newContext({ ...options, storageState });
      try {
        await localOnly(context);
        await context.addInitScript(observeTimings);
        const page = await context.newPage();
        const load = loadavg();
        await page.goto('/');
        const home = page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' });
        await expect(home).toBeVisible();
        await settle(page.mainFrame());
        if (capture) await page.screenshot({ path: info.outputPath('home.png'), scale: 'css' });
        await press(page.getByRole('link', { name: 'Jogos', exact: true }));
        const card = page.locator('[data-game-id="aprincar.memory-animals"]');
        await press(card.getByRole('link', { name: 'Jogar Memória dos Bichos' }));
        const iframe = page.locator('iframe[title="Memória dos Bichos"]');
        await expect(iframe).toBeVisible({ timeout: 15000 });
        const handle = await iframe.elementHandle();
        const frame = await handle?.contentFrame().finally(() => handle.dispose());
        if (!frame) throw new Error('No game frame');
        await frame.waitForFunction(() => Boolean(window.__APRINCAR_GAME_STATE__));
        await waitForGameInput(frame);
        await frame.getByRole('button', { name: 'Carta 1, fechada', exact: true }).focus();
        await page.keyboard.press('Space');
        await expect(frame.getByRole('button', { name: /Carta 1, aberta,/ })).toBeVisible();
        if (capture) await page.screenshot({ path: info.outputPath('game.png'), scale: 'css' });
        const game = await read(frame);
        await press(page.getByRole('button', { name: 'Sair do jogo' }));
        await press(page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar' }));
        await expect(iframe).toHaveCount(0);
        await expect(page).toHaveURL('/');
        await expect(home).toBeVisible();
        const host = await read(page.mainFrame());
        if (host.lcpMs === null || host.lcpMs <= 0) throw new Error('No home LCP candidate');
        if (!capture) {
          samples.push({
            load,
            host,
            game,
            lcpMs: host.lcpMs,
            inpMs: Math.max(host.inpMs, game.inpMs),
            cls: host.cls + game.cls,
          });
          console.log(profile.name, index + 1, JSON.stringify(samples.at(-1)));
        }
      } finally {
        await context.close();
      }
    }
    const result = {
      lcpMs: p75(samples.map((x) => x.lcpMs)),
      inpMs: p75(samples.map((x) => x.inpMs)),
      cls: p75(samples.map((x) => x.cls)),
    };
    writeFileSync(
      info.outputPath('vitals.json'),
      JSON.stringify({ environment, blocked, limits, samples, p75: result }, null, 2),
    );
    expect(blocked).toBe(0);
    expect(samples).toHaveLength(visits);
    expect.soft(result.lcpMs).toBeLessThanOrEqual(limits.lcpMs);
    expect.soft(result.inpMs).toBeLessThanOrEqual(limits.inpMs);
    expect.soft(result.cls).toBeLessThanOrEqual(limits.cls);
  });
}
