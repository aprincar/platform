import { test, expect } from '@playwright/test';

const drafts = [
  ['letter-sound-explorer', 'Explore os sons'],
  ['syllable-listening', 'Ouça e encontre'],
  ['word-builder', 'Monte a palavra'],
] as const;

for (const [slug, heading] of drafts) {
  test('real GameHost lifecycle: ' + slug, async ({ page, context }) => {
    const id = 'aprincar.' + slug;
    await page.goto('http://127.0.0.1:4186/validation/cloudflare/host.html?id=' + id);
    const summary = page.getByTestId('summary');
    await page.getByRole('button', { name: 'Abrir extensão' }).click();
    await expect
      .poll(async () => {
        const error = await page.getByRole('alert').textContent();
        if (error) return error;
        return (await page.getByTestId('source').allTextContents())[0] ?? 'loading';
      })
      .toBe('remote');
    const frame = page.frameLocator('iframe[title="Extensão em validação"]');
    await expect(frame.getByRole('heading', { name: heading })).toBeVisible();
    await expect(frame.getByRole('button', { name: 'Áudio silenciado pelo aplicativo' })).toBeDisabled();
    await expect(summary).toHaveText('{"started":1,"finished":0,"evidence":0,"rewards":0,"skills":0}');
    await page.getByRole('button', { name: 'Alternar mute do host' }).click();
    await expect(frame.getByRole('button', { name: 'Silenciar áudio' })).toBeEnabled();
    await page.getByRole('button', { name: 'Fechar extensão' }).click();
    await expect(summary).toHaveText('{"started":1,"finished":1,"evidence":0,"rewards":0,"skills":0}');
    await context.setOffline(true);
    try {
      await page.getByRole('button', { name: 'Abrir extensão' }).click();
      await expect(page.getByTestId('source')).toHaveText('cache');
      await expect(frame.getByRole('heading', { name: heading })).toBeVisible();
      await expect(summary).toHaveText('{"started":2,"finished":1,"evidence":0,"rewards":0,"skills":0}');
      await page.getByRole('button', { name: 'Fechar extensão' }).click();
      await expect(summary).toHaveText('{"started":2,"finished":2,"evidence":0,"rewards":0,"skills":0}');
    } finally {
      await context.setOffline(false);
    }
  });
}
