import { expect, type Frame, type Page } from '@playwright/test';

export type GameTarget = {
  value: string | number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  kind?: string;
  normalized?: { x: number; y: number };
};

export type GameState = {
  mode: string;
  variant?: string;
  familyId?: string;
  objective?: string;
  level: number;
  challenge: Record<string, unknown> & {
    answer?: string | number;
    options?: Array<string | number>;
    cards?: Array<{ id: string; pairId: string; value: string }>;
    pairs?: number;
  };
  targets: GameTarget[];
  viewport?: {
    width: number;
    height: number;
    portrait?: boolean;
  };
  selectedCount?: number;
  inputReady?: boolean;
  roundPause?: boolean;
  lastResult?: string | null;
  lastGesture?: string;
  matchedPairs?: number;
  moves?: number;
  strokeCount?: number;
  attempts?: number;
  paintSaved?: boolean;
  paintStrokeCount?: number;
};

declare global {
  interface Window {
    __APRINCAR_GAME_STATE__?: GameState;
  }
}

export async function completeOnboarding(page: Page, name: string, age?: number) {
  await page.goto('/');
  const state = await Promise.race([
    page
      .getByRole('heading', { name: 'Jogos educativos', exact: true })
      .waitFor({ state: 'visible', timeout: 8000 })
      .then(() => 'home')
      .catch(() => null),
    page
      .getByRole('heading', { name: 'Vamos criar seu espaço', exact: true })
      .waitFor({ state: 'visible', timeout: 8000 })
      .then(() => 'onboarding')
      .catch(() => null),
  ]);

  if (state === 'home') {
    await expect(page.locator('.approved-shell')).toBeVisible();
    return;
  }

  if (state !== 'onboarding') {
    await page.goto('/onboarding');
  }

  const onboardingHeading = page.getByRole('heading', { name: 'Vamos criar seu espaço' });
  await expect(onboardingHeading).toBeVisible({ timeout: 15000 });
  await page.getByLabel('Nome ou apelido').fill(name);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Quantos anos?' })).toBeVisible({
    timeout: 10000,
  });
  if (age !== undefined) await page.getByLabel('Idade aproximada').fill(String(age));
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'O que gosta de explorar?' })).toBeVisible({
    timeout: 10000,
  });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'O que desperta curiosidade?' })).toBeVisible({
    timeout: 10000,
  });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Tempo para brincar' })).toBeVisible({
    timeout: 10000,
  });
  await setInitialPin(page);
  await page.getByRole('button', { name: 'Criar meu espaço' }).click();
  await expect(page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' })).toBeVisible({
    timeout: 15000,
  });
  await expect(page.locator('.approved-shell')).toBeVisible();
}

export async function openGame(page: Page, gameId: string, title: string) {
  if (!page.url().includes('/discover')) {
    await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  }
  const card = page.locator(`[data-game-id="${gameId}"]`);
  await expect(card).toBeVisible({ timeout: 15000 });
  await card.getByRole('link', { name: `Jogar ${title}` }).click();
  const iframe = page.locator(`iframe[title="${title}"]`);
  await expect(iframe).toBeVisible({ timeout: 15000 });
  const handle = await iframe.elementHandle();
  const frame = await handle?.contentFrame().finally(() => handle.dispose());
  expect(frame).toBeTruthy();
  await expect
    .poll(async () => Boolean(await frame!.evaluate(() => window.__APRINCAR_GAME_STATE__)), {
      timeout: 15000,
    })
    .toBe(true);
  return { frame: frame!, iframe };
}

export async function getGameState(frame: Frame): Promise<GameState> {
  const state = await frame.evaluate(() => window.__APRINCAR_GAME_STATE__);
  expect(state).toBeTruthy();
  return state!;
}

export async function waitForGameInput(frame: Frame) {
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
}

async function canvasBox(frame: Frame) {
  const canvas = frame.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  return box!;
}

function logicalViewport(state: GameState) {
  const width = state.viewport?.width;
  const height = state.viewport?.height;
  if (
    typeof width === 'number' &&
    typeof height === 'number' &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  ) {
    return { width, height };
  }
  return { width: 960, height: 640 };
}

async function canvasTransform(frame: Frame) {
  const box = await canvasBox(frame);
  const state = await getGameState(frame);
  const viewport = logicalViewport(state);
  return (logical: { x: number; y: number }) => ({
    x: box.x + (logical.x / viewport.width) * box.width,
    y: box.y + (logical.y / viewport.height) * box.height,
  });
}

async function canvasPoint(frame: Frame, logical: { x: number; y: number }) {
  const transform = await canvasTransform(frame);
  return transform(logical);
}

export async function clickCanvasTarget(page: Page, frame: Frame, target: GameTarget) {
  expect(target.x).toBeDefined();
  expect(target.y).toBeDefined();
  const point = await canvasPoint(frame, { x: target.x!, y: target.y! });
  await page.mouse.click(point.x, point.y);
}

export async function dragCanvasTarget(page: Page, frame: Frame, from: GameTarget, to: GameTarget) {
  expect(from.x).toBeDefined();
  expect(from.y).toBeDefined();
  expect(to.x).toBeDefined();
  expect(to.y).toBeDefined();

  const start = await canvasPoint(frame, { x: from.x!, y: from.y! });
  const end = await canvasPoint(frame, { x: to.x!, y: to.y! });

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
}

type StrokePoint = { x: number; y: number };

/** Points that carry the shape: none of the others is further than this from the line between them. */
function outline(points: StrokePoint[], slack: number): StrokePoint[] {
  const a = points[0]!;
  const b = points.at(-1)!;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  let far = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const along = length ? ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length ** 2 : 0;
    const t = Math.max(0, Math.min(1, along));
    const distance = Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t);
    if (distance > far) [far, index] = [distance, i];
  }
  if (far <= slack) return [a, b];
  return [...outline(points.slice(0, index + 1), slack).slice(0, -1), ...outline(points.slice(index), slack)];
}

/**
 * Guides are dense curves. Follow the same line with the few stops a finger makes:
 * 2 px off and 40 px apart on a phone, and in proportion on larger boards.
 */
export function strokeRoute(points: StrokePoint[]): StrokePoint[] {
  const spread = (axis: 'x' | 'y') =>
    Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
  const scale = Math.max(1, Math.hypot(spread('x'), spread('y')) / 300);
  const stops = outline(points, 2 * scale);
  return stops.flatMap((to, i) => {
    if (i === 0) return [to];
    const from = stops[i - 1]!;
    const steps = Math.min(
      6,
      Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (40 * scale))),
    );
    return Array.from({ length: steps }, (_, step) => ({
      x: from.x + ((to.x - from.x) * (step + 1)) / steps,
      y: from.y + ((to.y - from.y) * (step + 1)) / steps,
    }));
  });
}

export async function drawCanvasStroke(page: Page, frame: Frame, points: Array<{ x: number; y: number }>) {
  expect(points.length).toBeGreaterThan(1);

  // A stroke uses one coordinate system. Re-read layout before every new stroke.
  const transform = await canvasTransform(frame);
  const [start, ...rest] = strokeRoute(points.map(transform));
  await page.mouse.move(start!.x, start!.y);
  await page.mouse.down();

  for (const next of rest) await page.mouse.move(next.x, next.y);

  await page.mouse.up();
}

export async function drawCanvasStrokeInTarget(
  page: Page,
  frame: Frame,
  target: GameTarget,
  points: Array<{ x: number; y: number }>,
) {
  expect(target.x).toBeDefined();
  expect(target.y).toBeDefined();
  expect(target.w).toBeDefined();
  expect(target.h).toBeDefined();
  expect(points.length).toBeGreaterThan(1);

  const left = target.x! - target.w! / 2;
  const top = target.y! - target.h! / 2;
  const logicalPoints = points.map((point) => ({
    x: left + point.x * target.w!,
    y: top + point.y * target.h!,
  }));

  await drawCanvasStroke(page, frame, logicalPoints);
}

export async function clickThreeTarget(page: Page, frame: Frame, target: GameTarget) {
  if (Number.isFinite(target.x) && Number.isFinite(target.y)) {
    const point = await canvasPoint(frame, { x: target.x!, y: target.y! });
    await page.mouse.click(point.x, point.y);
    return;
  }

  expect(target.normalized).toBeTruthy();
  const box = await canvasBox(frame);
  await page.mouse.click(box.x + target.normalized!.x * box.width, box.y + target.normalized!.y * box.height);
}

export async function setInitialPin(page: Page) {
  const pin = page.getByLabel('PIN do responsável');
  if (await pin.isVisible()) {
    await pin.fill('2468');
    await page.getByLabel('Confirme o PIN').fill('2468');
  }
}

export async function confirmAdult(page: Page, pin = '2468') {
  const input = page.getByLabel('PIN do responsável');
  await expect(input).toBeVisible();
  await input.fill(pin);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function allowCursivePractice(page: Page) {
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByRole('button', { name: /^Perfis \(/ }).click();
  await page.getByRole('button', { name: 'Idade e atividades' }).click();
  const choice = page.getByRole('checkbox', { name: /Permitir a Oficina de Cursiva/ });
  await expect(choice).not.toBeChecked();
  await choice.check();
  await page.getByRole('button', { name: 'Salvar idade' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/discover');
  await expect(page.locator('[data-game-id="aprincar.cursive-letters"]')).toBeVisible();
}
