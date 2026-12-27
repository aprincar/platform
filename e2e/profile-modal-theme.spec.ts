import { expect, test } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test.use({ viewport: { width: 320, height: 720 }, hasTouch: true, reducedMotion: 'reduce' });

for (const [theme, label] of [
  ['dark', 'Escuro'],
  ['contrast', 'Alto contraste'],
] as const) {
  test(`profile dialog keeps readable labels and unobstructed controls in ${theme}`, async ({ page }) => {
    await completeOnboarding(page, 'Teste', 6);
    await page.goto('/settings');
    await confirmAdult(page);
    await page.getByRole('button', { name: label, exact: true }).tap();
    await expect(page.locator('html')).toHaveAttribute('data-aprincar-theme', theme);
    await page.goto('/parent');
    await confirmAdult(page);
    await page.getByRole('button', { name: /^Perfis \(/ }).tap();
    await page.getByRole('button', { name: 'Novo Perfil' }).tap();
    const dialog = page.getByRole('dialog', { name: 'Cadastrar Nova Criança' });
    await expect(dialog).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-aprincar-theme', theme);
    const save = dialog.getByRole('button', { name: 'Salvar Perfil' });
    await dialog.getByLabel('Nome ou apelido').fill('Segundo');
    const age = dialog.getByRole('textbox', { name: 'Idade', exact: true });
    await age.fill('');
    await expect(save).toBeDisabled();
    await age.fill('15');
    await expect(save).toBeDisabled();
    await age.fill('14');
    await expect(save).toBeEnabled();
    const checks = await dialog.evaluate((root) => {
      const luminance = (color: string) => {
        const channels = color
          .match(/[0-9.]+/g)!
          .slice(0, 3)
          .map((x) => Number(x) / 255)
          .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
      };
      const labels = Array.from(root.querySelectorAll('h2,label'), (el) => {
        let background = el;
        while (background !== root && getComputedStyle(background).backgroundColor === 'rgba(0, 0, 0, 0)')
          background = background.parentElement!;
        const bg = luminance(getComputedStyle(background).backgroundColor);
        const fg = luminance(getComputedStyle(el).color);
        return { label: el.textContent, ratio: (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) };
      });
      const controls = Array.from(root.querySelectorAll('input,button'), (el) => el.getBoundingClientRect());
      const overlap = controls.some((a, i) =>
        controls.slice(i + 1).some((b) => a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y),
      );
      return {
        labels,
        overlap,
        heights: controls.map((c) => c.height),
        overflow: root.scrollWidth - root.clientWidth,
      };
    });
    expect(checks.labels.length).toBeGreaterThanOrEqual(3);
    for (const item of checks.labels) expect(item.ratio, item.label ?? '').toBeGreaterThanOrEqual(4.5);
    expect(checks.overlap).toBe(false);
    expect(Math.min(...checks.heights)).toBeGreaterThanOrEqual(44);
    expect(checks.overflow).toBeLessThanOrEqual(1);
    await save.tap();
    await expect(
      page.getByRole('button', { name: /Segundo.*14 anos · Ativo agora/, pressed: true }),
    ).toBeVisible();
  });
}
