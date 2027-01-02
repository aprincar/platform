import assert from 'node:assert/strict';
import { startBrowserHarness, targetBy, targetCenter, touchTap, waitFor } from './browser-harness.mjs';

const browser = await startBrowserHarness();
try {
  for (const slug of ['counting-animals', 'space-shapes-3d']) {
    for (const viewport of [{ width: 390, height: 844, mobile: true }, { width: 820, height: 1180, mobile: true }, { width: 1280, height: 800 }]) {
      const game = await browser.openGame(slug, { viewport, touch: true });
      try {
        for (let level = 1; level <= 3; level++) {
          const state = await game.state();
          assert.equal(state.level, level);
          const target = targetBy(state, slug === 'space-shapes-3d' ? 'shape' : 'choice', state.challenge.answer);
          await touchTap(game.client, targetCenter(target));
          if (level < 3) await waitFor(async () => { const next = await game.state(); return next.level === level + 1 && next.inputReady; }, { timeoutMs: 12000, label: `${slug}: next level` });
        }
        await waitFor(() => game.client.evaluate("!!document.querySelector('dialog.aprincar-round-break[open]')"), { timeoutMs: 12000, label: `${slug}: voluntary stop` });
        const dialog = await game.client.evaluate(`(() => {
          const dialog = document.querySelector('dialog.aprincar-round-break');
          const buttons = [...dialog.querySelectorAll('.aprincar-break-actions button')].map(button => ({ text: button.textContent, width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height }));
          return { label: dialog.getAttribute('aria-labelledby'), focused: document.activeElement.textContent, audio: !!dialog.querySelector('[aria-label="Ouvir opções para continuar ou sair"]'), buttons, width: dialog.getBoundingClientRect().width, windowWidth: innerWidth };
        })()`);
        assert.equal(dialog.label, 'aprincar-break-title');
        assert.equal(dialog.focused, 'Continuar');
        assert.equal(dialog.audio, true);
        assert.deepEqual(dialog.buttons.map(button => button.text), ['Continuar', 'Sair da brincadeira']);
        assert.ok(dialog.buttons.every(button => button.width >= 48 && button.height >= 48));
        assert.ok(dialog.width <= dialog.windowWidth);
        assert.equal((await game.state()).inputReady, false);
        assert.equal((await game.host()).storage['round-progress:v1'].nextLevel, 4);
        const shot = await game.client.send('Page.captureScreenshot', { format: 'png' });
        const fs = await import('node:fs');
        const out = process.env.APRINCAR_ROUND_SCREENSHOTS;
        if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/${slug}-${viewport.width}.png`, Buffer.from(shot.data, 'base64')); }
        if (viewport.width === 390) {
          await game.client.evaluate("document.querySelector('dialog [data-action=exit]').click()");
          assert.equal(await game.client.evaluate("document.querySelector('dialog h2').textContent"), 'Brincadeira encerrada');
          assert.equal((await game.state()).inputReady, false);
          assert.equal(await game.client.evaluate("document.querySelector('dialog [data-action=continue]').textContent"), 'Voltar a brincar');
        }
        await game.client.evaluate("document.querySelector('dialog [data-action=continue]').click()");
        await waitFor(async () => { const next = await game.state(); return next.level === 4 && next.inputReady; }, { timeoutMs: 12000, label: `${slug}: voluntary continuation` });
        console.log(`PASS ${slug} ${viewport.width}x${viewport.height}`);
      } finally { await game.close(); }
    }
  }
} finally { await browser.close(); }
