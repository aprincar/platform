import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

test.use({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });

for (const level of [1, 5]) {
  test(`30 seeds vary color and angle independently of the solid at level ${level}`, async ({ page }) => {
    // Load the built game. Supply only a starting level, never an evidence ACK.
    await page.addInitScript(() => {
      const params = new URLSearchParams(location.search);
      Date.now = () => Number(params.get('seed'));
      addEventListener('DOMContentLoaded', () => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = ({ data }) => {
          if (!data.requestId) return;
          const payload = data.type === 'storage.get' ? { nextLevel: Number(params.get('level')) } : {};
          port1.postMessage({
            type: 'host.response',
            requestId: data.requestId,
            ok: ['session.start', 'storage.get'].includes(data.type),
            payload,
          });
        };
        window.postMessage({ type: 'APRINCAR_CONNECT', protocolVersion: 1 }, '*', [port2]);
      });
    });
    const draws = [];
    for (let seed = 1; seed <= 30; seed++) {
      await page.goto(`/extensions/space-shapes-3d/game.html?seed=${seed}&level=${level}`);
      const alternative = page.getByRole('button', { name: 'Explorar em 2D' });
      if (await alternative.isVisible()) await alternative.click();
      await page.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.inputReady);
      const snapshot = (await page.evaluate(() => window.__APRINCAR_GAME_STATE__!)) as {
        level: number;
        attempts: number;
        challenge: { answer: string };
        targets: Array<{ value: string; color: number; pitch: number; yaw: number }>;
      };
      const { targets, challenge } = snapshot;
      expect(snapshot.level).toBe(level);
      expect(snapshot.attempts).toBe(0);
      expect(targets).toHaveLength(level === 1 ? 3 : 4);
      expect(targets.filter((t) => t.value === challenge.answer)).toHaveLength(1);
      expect(new Set(targets.map((t) => t.color)).size).toBe(targets.length);
      expect(new Set(targets.map((t) => t.value)).size).toBe(targets.length);
      expect(targets.every((t) => Number.isFinite(t.pitch) && Number.isFinite(t.yaw))).toBe(true);
      expect(new Set(targets.map((t) => t.pitch)).size).toBe(1);
      expect(new Set(targets.map((t) => t.yaw)).size).toBe(1);
      draws.push({ seed, answer: challenge.answer, targets });
    }
    await writeFile(test.info().outputPath('draws.json'), JSON.stringify(draws));
    const options = draws.flatMap(({ answer, targets }) =>
      targets.map((target, index) => ({ ...target, index, correct: target.value === answer })),
    );
    for (const solid of ['cube', 'sphere', 'cone', 'cylinder']) {
      const occurrences = options.filter((t) => t.value === solid);
      expect(occurrences.some((t) => t.correct)).toBe(true);
      expect(new Set(occurrences.map((t) => t.color)).size).toBeGreaterThanOrEqual(3);
      expect(new Set(occurrences.map((t) => t.index)).size).toBeGreaterThanOrEqual(3);
    }
    for (const correct of [true, false]) {
      const choices = options.filter((t) => t.correct === correct);
      expect(new Set(choices.map((t) => t.color)).size).toBe(4);
      expect(new Set(choices.map((t) => t.pitch)).size).toBe(30);
      expect(new Set(choices.map((t) => t.yaw)).size).toBe(30);
    }
  });
}
