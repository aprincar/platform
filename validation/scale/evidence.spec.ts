import { writeFileSync } from 'node:fs';
import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { completeOnboarding, confirmAdult } from '../../e2e/helpers';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const skillId = 'math.counting.1-10';

async function seed(page: Page) {
  return page.evaluate(
    async ({ root, skillId }) => {
      const load = (url: string) => import(/* @vite-ignore */ url);
      const { db } = await load('/@fs' + root + '/packages/storage/src/index.ts');
      const { LEARNING_TRAILS } = await load('/@fs' + root + '/packages/learning-engine/src/index.ts');
      const { ProgressEngine } = await load('/@fs' + root + '/packages/progress-engine/src/index.ts');
      const profile = (await db.profiles.toArray())[0];
      const profiles = [
        profile,
        ...[1, 2].map((n) => ({ ...profile, id: 'scale-' + n, name: 'Perfil ' + n })),
      ];
      const steps = LEARNING_TRAILS.flatMap((trail: any) => trail.steps);
      const engine = new ProgressEngine();
      const now = Date.now();
      const reference = [];
      await db.profiles.bulkPut(profiles);
      for (const [index, { id: profileId }] of profiles.entries()) {
        const evidence = Array.from({ length: 10000 }, (_, i) => {
          const step = steps[(i + index) % steps.length];
          const independent = i % 11 !== index;
          return {
            id: 'e-' + index + '-' + String(i).padStart(5, '0'),
            profileId,
            skillId: step.skillId,
            gameId: step.gameId,
            sessionId: 's-' + Math.floor(i / 21),
            occurredAt: new Date(now - Math.floor(i / 35) * 86400000).toISOString(),
            result: i % 19 === index ? 'observed' : i % 13 === index ? 'failure' : 'success',
            independent,
            assistance: independent ? 'none' : 'hint',
            attempts: 1,
            confidence: 0.9,
            difficulty: 0.5,
            ...(i % 23 === 0 ? {} : { independenceExplicit: true, attemptsExplicit: true }),
            ...(i % 29 === 0
              ? {}
              : { trust: i % 17 === index ? 'experimental' : i % 31 === index ? 'community' : 'official' }),
            metadata: { variant: 'scale', round: i },
          };
        });
        await db.evidence.bulkAdd(evidence);
        await db.skillStates.put(engine.calculate(profileId, skillId, evidence));
        reference.push({
          profileId,
          total: evidence.filter((e) => e.skillId === skillId && e.trust !== 'experimental').length,
        });
      }
      return reference;
    },
    { root, skillId },
  );
}

async function capture(page: Page, info: TestInfo, screen: string) {
  const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [844, 390],
    [768, 1024],
    [820, 1180],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async (screen) => {
      await document.fonts.ready;
      const section =
        screen === 'detail' ? document.querySelector('.skill-evidence-list')?.parentElement : null;
      window.scrollTo(0, section ? window.scrollY + section.getBoundingClientRect().top - 82 : 0);
    }, screen);
    const meta = await page.evaluate(() => ({
      dpr: window.devicePixelRatio,
      theme: document.documentElement.dataset.aprincarTheme,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    console.log(
      JSON.stringify({ sha, screen, width, height, browser: page.context().browser()?.version(), ...meta }),
    );
    await page.screenshot({ path: info.outputPath(screen + '-' + width + '.png') });
    expect.soft(meta.overflow).toBeLessThanOrEqual(0);
    if (screen === 'detail') {
      const sizes = await page
        .locator('.skill-history-nav button')
        .evaluateAll((buttons) =>
          buttons.map(
            (button) =>
              button.getBoundingClientRect().height >= 44 && button.getBoundingClientRect().width >= 44,
          ),
        );
      expect(sizes).toEqual([true, true, true, true]);
      const clipped = await page
        .locator('.skill-history .mantine-Badge-label')
        .evaluateAll((labels) => labels.filter((label) => label.scrollWidth > label.clientWidth + 1).length);
      expect.soft(clipped).toBe(0);
    }
  }
}

test('three profiles with 10,000 events each retain their own recommendations and paged history', async ({
  page,
}, info) => {
  await completeOnboarding(page, 'Perfil Zero', 5);
  const reference = await seed(page);
  console.log(
    'totals',
    reference.map((item) => item.total),
  );
  await page.reload();
  await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
  await capture(page, info, 'home');
  await page.goto('/parent');
  await confirmAdult(page);
  await expect(
    page.getByRole('region', { name: 'Trilhas de aprendizagem' }).locator('.skill-row').first(),
  ).toBeVisible();
  await capture(page, info, 'parent');
  await page.goto('/parent/skills/' + skillId);
  await confirmAdult(page);
  const rows = page.locator('.skill-evidence-item');
  await expect(
    page.getByRole('heading', { name: 'Histórico de evidências registradas (' + reference[0].total + ')' }),
  ).toBeVisible();
  console.log('rendered rows', await rows.count());
  await capture(page, info, 'detail');
  expect(await rows.count()).toBe(10);
  const last = Math.ceil(reference[0].total / 10);
  const nav = page.getByRole('navigation', { name: 'Páginas do histórico' });
  const next = nav.getByRole('button', { name: 'Próxima página' });
  const previous = nav.getByRole('button', { name: 'Página anterior' });
  const status = nav.getByRole('status');
  const firstRows = await rows.allTextContents();
  await expect(status).toHaveText('Página 1 de ' + last);
  await expect(previous).toBeDisabled();
  await next.press('Enter');
  await expect(status).toHaveText('Página 2 de ' + last);
  await expect(next).toBeFocused();
  expect(await rows.allTextContents()).not.toEqual(firstRows);
  await previous.press('Space');
  await expect(status).toHaveText('Página 1 de ' + last);
  expect(await rows.allTextContents()).toEqual(firstRows);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.context().setOffline(true);
  const lastButton = nav.getByRole('button', { name: 'Última página' });
  if (info.project.use.hasTouch) await lastButton.tap();
  else await lastButton.click();
  await expect(status).toHaveText('Página ' + last + ' de ' + last);
  await expect(next).toBeDisabled();
  await expect(rows).toHaveCount(reference[0].total % 10 || 10);
  await page.screenshot({ path: info.outputPath('last-320.png') });
  await previous.click();
  await expect(status).toHaveText('Página ' + (last - 1) + ' de ' + last);
  await expect(rows).toHaveCount(10);
  await nav.getByRole('button', { name: 'Primeira página' }).click();
  await expect(status).toHaveText('Página 1 de ' + last);
  expect(await rows.allTextContents()).toEqual(firstRows);
  await page.context().setOffline(false);
  for (const preference of ['light', 'dark', 'contrast'] as const) {
    await page.evaluate(async (preference) => {
      const load = (url: string) => import(/* @vite-ignore */ url);
      const { applyThemePreference } = await load('/src/theme.ts');
      applyThemePreference(preference);
      document.documentElement.style.fontSize = '200%';
      document.querySelector('.skill-history-nav')?.scrollIntoView({ block: 'center' });
    }, preference);
    await next.press('Tab');
    await lastButton.press('Shift+Tab');
    await expect(next).toBeFocused();
    const audit = await next.evaluate((button) => {
      const css = getComputedStyle(button);
      const luminance = (color: string) => {
        const [r, g, b] = color
          .match(/[0-9.]+/g)!
          .slice(0, 3)
          .map((value) => {
            const v = Number(value) / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const a = luminance(css.color),
        b = luminance(css.backgroundColor);
      return {
        contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    console.log('theme', preference, audit);
    await page.screenshot({ path: info.outputPath('zoom-' + preference + '.png') });
    expect.soft(audit.contrast).toBeGreaterThanOrEqual(3);
    expect.soft(audit.overflow).toBeLessThanOrEqual(0);
  }
});

// Compare the paged read with a deliberately unbounded oracle only in the
// disposable browser. Query times exclude seeding, UI rendering and assertions.
test('all evidence pages, learning summaries and recommendations match a full scan', async ({
  page,
}, info) => {
  test.setTimeout(480000);
  await completeOnboarding(page, 'Três perfis', 5);
  const reference = await seed(page);
  const report = await page.evaluate(
    async ({ root, skillId, reference }) => {
      const load = (url: string) => import(/* @vite-ignore */ url);
      const { db, readSkillHistory, visitProfileEvidence } = await load(
        '/@fs' + root + '/packages/storage/src/index.ts',
      );
      const { ProgressEngine } = await load('/@fs' + root + '/packages/progress-engine/src/index.ts');
      const { LEARNING_TRAILS, getTrailProgress, recommendNextExperience, summarizeLearningTrails } =
        await load('/@fs' + root + '/packages/learning-engine/src/index.ts');
      const { loadTrailEvidence } = await load('/src/trail-evidence.ts');
      const registry = await (await fetch('/registry.json')).json();
      const gameIds = new Set(registry.map((entry: any) => entry.id));
      const nowMs = Date.now();
      const raw: number[] = [],
        paged: number[] = [],
        history: number[] = [],
        fullHistory: number[] = [];
      const same = (a: unknown, b: unknown, reason: string) => {
        if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(reason);
      };
      const profiles = [];
      for (const { profileId, total } of reference) {
        const profile = await db.profiles.get(profileId);
        const skillStates = await db.skillStates.where('profileId').equals(profileId).toArray();
        const all = await db.evidence.where('profileId').equals(profileId).toArray();
        same(all.length, 10000, 'Missing synthetic events');
        const ids: string[] = [];
        await visitProfileEvidence(db, profileId, (rows: any[]) => {
          if (rows.length > 512) throw new Error('Unbounded read');
          ids.push(...rows.map((row) => row.id));
        });
        same(
          ids,
          all.map((row: any) => row.id),
          'Batch ordering or isolation changed',
        );
        const evaluateHistory = (evidence: any) => ({
          home: recommendNextExperience({ profile, registry, skillStates, evidence, nowMs }),
          parent: summarizeLearningTrails(profileId, evidence, registry, nowMs),
          trail: LEARNING_TRAILS.map((trail: any) =>
            getTrailProgress(trail, profileId, evidence, gameIds, nowMs),
          ),
        });
        const expected = evaluateHistory(all);
        const current = await loadTrailEvidence(profileId, nowMs);
        same(evaluateHistory(current), expected, 'Learning summary differs from full scan');
        same(new ProgressEngine().calculate(profileId, skillId, all), skillStates[0], 'Skill state changed');
        const sort = (a: any, b: any) => b.occurredAt.localeCompare(a.occurredAt);
        const ordered = all
          .filter((event: any) => event.skillId === skillId && event.trust !== 'experimental')
          .sort(sort);
        same(ordered.length, total, 'Unexpected experimental or legacy events');
        let request, previous;
        let count = 0;
        do {
          const start = performance.now();
          const result = await readSkillHistory(db, profileId, skillId, request);
          history.push(performance.now() - start);
          same(result.total, total, 'Wrong total');
          same(result.page, Math.floor(count / 10) + 1, 'Wrong page');
          same(result.evidence, ordered.slice(count, count + 10), 'Lost, reordered or mixed evidence');
          if (!result.evidence.length) throw new Error('Page did not advance');
          count += result.evidence.length;
          previous = result.previous;
          request = result.next;
        } while (request);
        same(count, total, 'Incomplete history');
        const penultimate = await readSkillHistory(db, profileId, skillId, previous);
        same(
          penultimate.evidence,
          ordered.slice((penultimate.page - 1) * 10, penultimate.page * 10),
          'Backwards pagination differs',
        );
        same(
          await db.skillStates.where('profileId').equals(profileId).toArray(),
          skillStates,
          'Read mutated state',
        );
        for (let i = 0; i < 7; i++) {
          const time = performance.now();
          evaluateHistory(await db.evidence.where('profileId').equals(profileId).toArray());
          raw.push(performance.now() - time);
          const second = performance.now();
          evaluateHistory(await loadTrailEvidence(profileId, nowMs));
          paged.push(performance.now() - second);
          const third = performance.now();
          const events = await db.evidence
            .where('[profileId+skillId]')
            .equals([profileId, skillId])
            .toArray();
          events.filter((row: any) => row.trust !== 'experimental').sort(sort);
          fullHistory.push(performance.now() - third);
        }
        const initial = await readSkillHistory(db, profileId, skillId);
        const extra = {
          ...ordered[0],
          id: 'concurrent-' + profileId,
          occurredAt: new Date(nowMs + 1000).toISOString(),
        };
        await db.evidence.add(extra);
        const restarted = await readSkillHistory(db, profileId, skillId, initial.next);
        same(restarted.page, 1, 'Appending evidence left a stale page number');
        same(restarted.evidence[0], extra, 'Fresh evidence was not visible after a concurrent write');
        await db.evidence.delete(extra.id);
        same(await db.evidence.where('profileId').equals(profileId).count(), all.length, 'History changed');
        profiles.push({
          events: all.length,
          reviewSteps: current.byStep.size,
          visibleRows: total,
          pages: Math.ceil(count / 10),
        });
      }
      const stats = (values: number[]) => ({
        n: values.length,
        p95Ms: [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1],
        samplesMs: values,
      });
      return {
        profiles,
        raw: stats(raw),
        paged: stats(paged),
        history: stats(history),
        fullHistory: stats(fullHistory),
      };
    },
    { root, skillId, reference },
  );
  writeFileSync(info.outputPath('queries.json'), JSON.stringify(report));
  await info.attach('queries.json', { body: JSON.stringify(report), contentType: 'application/json' });
  console.log(JSON.stringify(report, (k, v) => (k === 'samplesMs' ? undefined : v)));
  expect(report.profiles).toHaveLength(3);
  expect(report.raw.n).toBe(21);
  expect(report.paged.n).toBe(21);
  expect(report.history.n).toEqual(report.profiles.reduce((n, p) => n + p.pages, 0));
});
