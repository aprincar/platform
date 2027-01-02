import { expect, test, type Frame, type Page } from '@playwright/test';
import { clickCanvasTarget, dragCanvasTarget, getGameState, waitForGameInput } from './helpers';

type Bounds = { x: number; y: number; right: number; bottom: number; area: number };

// Measure the actually rendered, colored silhouettes, not the clamped hit targets.
export async function silhouettes(page: Page, frame: Frame) {
  await frame.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  const canvas = frame.locator('#three-canvas');
  const ratioError = await canvas.evaluate((el: HTMLCanvasElement) => {
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio, 2);
    return Math.max(Math.abs(el.width - rect.width * ratio), Math.abs(el.height - rect.height * ratio));
  });
  expect(ratioError).toBeLessThanOrEqual(1);
  const rect = (await canvas.boundingBox())!;
  const hud = (await frame.locator('.three-ui').boundingBox())!;
  const top = Math.ceil(hud.y + hud.height - rect.y);
  const png = await canvas.screenshot({ scale: 'css' });
  return page.evaluate(
    async ({ data, top }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const { width, height } = canvas;
      const pixels = ctx.getImageData(0, 0, width, height).data;
      const mask = new Uint8Array(width * height);
      // The extreme bottom-left corner is outside every valid shape.
      const bg = (height - 1) * width * 4;
      for (let y = top; y < height; y++)
        for (let x = 0; x < width; x++) {
          const p = (y * width + x) * 4;
          // Hint lighting can desaturate a solid. Compare with the actual
          // neutral background, rather than splitting it by saturation.
          const delta = Math.max(
            Math.abs(pixels[p]! - pixels[bg]!),
            Math.abs(pixels[p + 1]! - pixels[bg + 1]!),
            Math.abs(pixels[p + 2]! - pixels[bg + 2]!),
          );
          if (delta > 16) mask[y * width + x] = 1;
        }
      const boxes: Bounds[] = [];
      for (let start = 0; start < mask.length; start++) {
        if (!mask[start]) continue;
        mask[start] = 0;
        const stack = [start];
        let x = width,
          y = height,
          right = 0,
          bottom = 0,
          area = 0;
        while (stack.length) {
          const p = stack.pop()!;
          const px = p % width,
            py = Math.floor(p / width);
          x = Math.min(x, px);
          y = Math.min(y, py);
          right = Math.max(right, px + 1);
          bottom = Math.max(bottom, py + 1);
          area++;
          for (const [dx, dy] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ]) {
            const nx = px + dx!,
              ny = py + dy!;
            if (nx < 0 || nx >= width || ny < top || ny >= height) continue;
            const next = ny * width + nx;
            if (mask[next]) {
              mask[next] = 0;
              stack.push(next);
            }
          }
        }
        if (area >= 150) boxes.push({ x, y, right, bottom, area });
      }
      return { width, height, top, boxes };
    },
    { data: png.toString('base64'), top },
  );
}

async function checkFraming(page: Page, frame: Frame) {
  const rendered = await silhouettes(page, frame);
  expect(rendered.boxes, 'four visibly distinct colored solids').toHaveLength(4);
  for (const b of rendered.boxes) {
    expect(b.x, 'left margin').toBeGreaterThanOrEqual(8);
    expect(b.right, 'right margin').toBeLessThanOrEqual(rendered.width - 8);
    expect(b.y, 'clear of HUD').toBeGreaterThanOrEqual(rendered.top + 6);
    expect(b.bottom, 'bottom margin').toBeLessThanOrEqual(rendered.height - 8);
    expect(b.right - b.x, 'recognizable width').toBeGreaterThanOrEqual(34);
    expect(b.bottom - b.y, 'recognizable height').toBeGreaterThanOrEqual(34);
  }
  for (let i = 0; i < rendered.boxes.length; i++)
    for (let j = i + 1; j < rendered.boxes.length; j++) {
      const a = rendered.boxes[i]!,
        b = rendered.boxes[j]!;
      const gap = Math.max(b.x - a.right, a.x - b.right, b.y - a.bottom, a.y - b.bottom);
      expect(gap, 'visible separation').toBeGreaterThanOrEqual(5);
    }
  const state = await getGameState(frame);
  const center = state.targets.find((t) => t.value === 'sphere')!;
  const sphere = rendered.boxes.find(
    (b) => b.x <= center.x! && b.right > center.x! && b.y <= center.y! && b.bottom > center.y!,
  )!;
  expect(sphere, 'sphere at its registered center').toBeTruthy();
  expect(
    Math.abs(sphere.right - sphere.x - (sphere.bottom - sphere.y)),
    'sphere stays round even near a viewport edge',
  ).toBeLessThanOrEqual(3);
  for (const t of state.targets) {
    expect(t.w).toBeGreaterThanOrEqual(64);
    expect(t.h).toBeGreaterThanOrEqual(64);
  }
}

export async function exerciseFraming(page: Page, frame: Frame) {
  for (let level = 1; level < 5; level++) {
    await waitForGameInput(frame);
    const s = await getGameState(frame);
    expect(s.level).toBe(level);
    await clickCanvasTarget(
      page,
      frame,
      s.targets.find((t) => t.value === s.challenge.answer)!,
    );
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(level);
    if (level === 3) {
      const pause = frame.getByRole('dialog');
      await expect(pause).toContainText('Que outro objeto tem essa forma?');
      await page.screenshot({ path: test.info().outputPath('everyday-solids.png'), scale: 'css' });
      await pause.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await waitForGameInput(frame);
    const next = await getGameState(frame);
    const color = (t: { value: string | number }) => (t as { color?: number }).color;
    for (const target of next.targets) {
      const previous = s.targets.find((item) => item.value === target.value);
      if (previous) expect(color(target)).not.toBe(color(previous));
    }
  }
  await waitForGameInput(frame);
  await page.screenshot({ path: test.info().outputPath('phase5.png'), scale: 'css' });
  await checkFraming(page, frame);
  const pending = await frame.evaluate(async () => {
    const original = window.requestAnimationFrame;
    let scheduled = 0;
    window.requestAnimationFrame = (fn) => {
      scheduled++;
      return original.call(window, fn);
    };
    try {
      for (let i = 0; i < 4; i++) await new Promise((resolve) => original.call(window, resolve));
      return scheduled;
    } finally {
      window.requestAnimationFrame = original;
    }
  });
  expect(pending, 'no idle animation loop in reduced motion').toBe(0);
  const viewport = page.viewportSize()!;
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 844, height: 390 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
    viewport,
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(async () => (await getGameState(frame)).viewport?.portrait)
      .toBe(size.height >= size.width);
    await checkFraming(page, frame);
    expect((await getGameState(frame)).level).toBe(5);
    expect((await getGameState(frame)).attempts).toBe(0);
    await page.screenshot({
      path: test.info().outputPath('solids-' + size.width + 'x' + size.height + '.png'),
      scale: 'css',
    });
  }
  // Enlarging the instructions must reflow the stage even when the
  // browser keeps the iframe viewport at its original dimensions.
  await page.setViewportSize({ width: 320, height: 568 });
  await checkFraming(page, frame);
  const enlarged = await frame.addStyleTag({
    content: '.three-ui h1 { font-size:44px } .three-ui #three-status { font-size:26px }',
  });
  await checkFraming(page, frame);
  await page.screenshot({ path: test.info().outputPath('large-text.png'), scale: 'css' });
  await enlarged.evaluate((el) => {
    el.parentNode!.removeChild(el);
  });
  await page.setViewportSize(viewport);
  await checkFraming(page, frame);
  const s = await getGameState(frame);
  const start = s.targets[0]!;
  await dragCanvasTarget(page, frame, start, { ...start, x: start.x! + 70, y: start.y! + 36 });
  expect((await getGameState(frame)).attempts).toBe(0);
  expect((await getGameState(frame)).lastGesture).toBe('drag');
  await checkFraming(page, frame);
  const wrong = s.targets.find((t) => t.value !== s.challenge.answer)!;
  for (let i = 0; i < 2; i++) {
    await waitForGameInput(frame);
    await clickCanvasTarget(page, frame, wrong);
    await expect.poll(async () => (await getGameState(frame)).attempts).toBe(i + 1);
  }
  await waitForGameInput(frame);
  await expect(frame.locator('#three-status')).toContainText('Dica');
  await checkFraming(page, frame);
  await page.screenshot({ path: test.info().outputPath('hint.png'), scale: 'css' });
  await clickCanvasTarget(
    page,
    frame,
    s.targets.find((t) => t.value === s.challenge.answer)!,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(5);
}
