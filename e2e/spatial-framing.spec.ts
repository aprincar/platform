import { test } from '@playwright/test';
import { completeOnboarding, openGame } from './helpers';
import { exerciseFraming } from './spatial-framing';

test.use({ reducedMotion: 'reduce' });
test('four 3D solids remain visible and apart after rotation and hint', async ({ page }) => {
  test.setTimeout(120_000);
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await exerciseFraming(page, frame);
});
