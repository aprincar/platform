import { test, expect } from '@playwright/test';

test('GameHost bounds flood and rejects oversized payload before reaching services', async ({ page }) => {
  await page.goto('http://127.0.0.1:4186/validation/cloudflare/queue.html');
  const replies = page.frameLocator('iframe').locator('#responses');
  await expect.poll(async () => JSON.parse((await replies.textContent()) || '[]').length).toBe(9);
  const rejected = JSON.parse((await replies.textContent()) || '[]');
  expect(rejected.filter((r: { error?: string }) => r.error === 'Game request queue is full')).toHaveLength(
    8,
  );
  expect(rejected.find((r: { requestId: string }) => r.requestId === 'invalid')?.ok).toBe(false);
  expect(await page.locator('#calls').textContent()).toBe('[]');
  await page.getByRole('button', { name: 'Liberar' }).click();
  await expect.poll(async () => JSON.parse((await replies.textContent()) || '[]').length).toBe(41);
  expect(JSON.parse((await page.locator('#calls').textContent()) || '[]')).toEqual(
    Array.from({ length: 32 }, (_, i) => i),
  );
});
