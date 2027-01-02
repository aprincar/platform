import { expect, test } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('replays the current challenge, not just static help, using a local Brazilian voice', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    const events: Array<{ text: string; lang: string; voice: string }> = [];
    let voices = [
      { name: 'Remote Brazilian', lang: 'pt-BR', localService: false },
      { name: 'Local Portugal', lang: 'pt-PT', localService: true },
      { name: 'Local Brazil', lang: 'pt-BR', localService: true },
    ];
    let cancels = 0;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => voices,
        speak: (value: any) => {
          events.push({ text: value.text, lang: value.lang, voice: value.voice.name });
          value.onstart?.();
        },
        cancel: () => {
          cancels++;
        },
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: class {
        constructor(public text: string) {}
      },
    });
    Object.assign(window, {
      __speechProbe: {
        events,
        getCancels: () => cancels,
        noVoice: () => {
          voices = voices.filter((v) => v.name !== 'Local Brazil');
        },
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.letter-hunt', 'Caça às Letras');
  await waitForGameInput(frame);
  const prompt = frame.locator('.aprincar-game-prompt');
  const replay = frame.getByRole('button', { name: 'Ouvir desafio', exact: true });
  await expect(replay).toBeVisible();
  expect((await replay.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await context.setOffline(true);
  try {
    const initial = await getGameState(frame);
    const initialText = await prompt.innerText();
    await replay.click();
    const spoken = () => frame.evaluate(() => (window as any).__speechProbe.events);
    await expect.poll(spoken).toEqual([{ text: initialText, lang: 'pt-BR', voice: 'Local Brazil' }]);
    await clickCanvasTarget(
      page,
      frame,
      initial.targets.find((t) => t.kind === 'choice' && t.value === initial.challenge.answer)!,
    );
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(initial.level);
    await replay.click();
    await expect
      .poll(async () => (await spoken()).at(-1))
      .toEqual({
        text: await prompt.innerText(),
        lang: 'pt-BR',
        voice: 'Local Brazil',
      });
    await page.getByRole('button', { name: 'Silenciar jogo' }).click();
    await expect.poll(() => frame.evaluate(() => (window as any).AprincarAudio.isMuted())).toBe(true);
    const before = (await spoken()).length;
    await replay.click();
    await expect(frame.locator('.aprincar-game-feedback')).toContainText('Som silenciado');
    expect((await spoken()).length).toBe(before);
    await page.getByRole('button', { name: 'Ativar som do jogo' }).click();
    await expect.poll(() => frame.evaluate(() => (window as any).AprincarAudio.isMuted())).toBe(false);
    await frame.evaluate(() => (window as any).__speechProbe.noVoice());
    await replay.click();
    await expect(frame.locator('.aprincar-game-feedback')).toContainText(
      'Voz em português do Brasil indisponível',
    );
    expect((await spoken()).length).toBe(before);
  } finally {
    await context.setOffline(false);
  }
});
