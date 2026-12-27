// A short, voluntary break does not reset the next challenge's level.
(() => {
  const key = 'round-progress:v1';
  const batchSize = 3;

  async function restore(progressKey = key) {
    const value = await aprincar.storage.get(progressKey);
    if (value?.demo) return { level: 1, demo: true };
    if (value == null) return { level: 1, demo: false };
    if (!Number.isSafeInteger(value.nextLevel) || value.nextLevel < 1) {
      throw new Error('Invalid round progress');
    }
    return { level: value.nextLevel, demo: false };
  }

  async function save(nextLevel, progressKey = key) {
    const reply = await aprincar.storage.advanceLevel(nextLevel, progressKey);
    if (reply?.demo) return { demo: true };
    if (reply?.saved !== true || !Number.isSafeInteger(reply.nextLevel) || reply.nextLevel < nextLevel) throw new Error('Round progress not confirmed');
    return { demo: false };
  }

  function offer(onContinue, warning = '') {
    const dialog = document.createElement('dialog');
    dialog.className = 'aprincar-round-break';
    dialog.setAttribute('aria-labelledby', 'aprincar-break-title');
    dialog.innerHTML = '<h2 id="aprincar-break-title">Vamos parar por aqui?</h2>' +
      '<p>Você pode parar agora ou continuar brincando.</p>' +
      '<p class="aprincar-break-warning" role="status"></p>' +
      '<div class="aprincar-break-actions">' +
      '<button type="button" data-action="continue">Continuar</button>' +
      '<button type="button" data-action="exit">Sair da brincadeira</button></div>';
    const style = document.createElement('style');
    style.textContent = '.aprincar-round-break{box-sizing:border-box;width:min(90vw,420px);max-height:90vh;overflow:auto;border:1px solid #dce8f7;border-radius:22px;padding:24px;background:#fff;color:#0f172a;font-family:system-ui,sans-serif;box-shadow:0 20px 55px rgba(37,99,235,.15)}.aprincar-round-break::backdrop{background:rgba(15,23,42,.55)}.aprincar-round-break h2{font-size:24px;line-height:1.2;margin:0 0 12px}.aprincar-round-break p{font-size:16px;line-height:1.45;margin:0 0 18px}.aprincar-round-break .aprincar-break-warning:empty,.aprincar-round-break .aprincar-break-audio-notice:empty{display:none}.aprincar-round-break .aprincar-instruction-replay{min-height:52px;margin:0 0 14px}.aprincar-break-actions{display:flex;flex-wrap:wrap;gap:12px}.aprincar-break-actions button{min-height:52px;flex:1 1 150px;border:2px solid #2563eb;border-radius:12px;background:white;color:#1d4ed8;font:600 16px system-ui;cursor:pointer;padding:8px 16px}.aprincar-break-actions button:focus-visible{outline:3px solid #245cf6;outline-offset:3px}';
    // In a short embedded viewport the browser may scroll just enough
    // to show the button, leaving its keyboard focus outline clipped.
    style.textContent += '@media(max-height:320px){.aprincar-round-break{padding:12px 18px;max-height:calc(100vh - 12px)}.aprincar-round-break h2{font-size:21px;margin-bottom:6px}.aprincar-round-break p{margin-bottom:10px}.aprincar-round-break .aprincar-instruction-replay{margin-bottom:10px}.aprincar-break-actions button{padding:6px 10px;scroll-margin:8px}}';
    document.head.append(style);
    document.body.append(dialog);
    const heading = dialog.querySelector('h2');
    const message = dialog.querySelector('p');
    const warningNode = dialog.querySelector('.aprincar-break-warning');
    const continueButton = dialog.querySelector('[data-action=continue]');
    const exitButton = dialog.querySelector('[data-action=exit]');
    warningNode.textContent = warning;
    if (window.AprincarInstructions?.createReplayButton) {
      const notice = document.createElement('p');
      notice.className = 'aprincar-break-audio-notice';
      notice.setAttribute('role', 'status');
      const replay = window.AprincarInstructions.createReplayButton(
        () => `${heading.textContent} ${message.textContent}`,
        text => { notice.textContent = text; },
        () => { notice.textContent = ''; }
      );
      replay.setAttribute('aria-label', 'Ouvir opções para continuar ou sair');
      dialog.insertBefore(replay, dialog.querySelector('.aprincar-break-actions'));
      dialog.insertBefore(notice, dialog.querySelector('.aprincar-break-actions'));
    }
    let stopped = false;
    dialog.addEventListener('cancel', event => event.preventDefault());
    continueButton.addEventListener('click', () => {
      window.AprincarInstructions?.stop();
      dialog.close();
      dialog.remove();
      style.remove();
      onContinue();
    });
    exitButton.addEventListener('click', () => {
      window.AprincarInstructions?.stop();
      if (stopped) { window.close(); return; }
      if (window.parent !== window && aprincar.requestExit()) return;
      stopped = true;
      heading.textContent = 'Brincadeira encerrada';
      message.textContent = 'Você pode fechar esta aba quando quiser.';
      continueButton.textContent = 'Voltar a brincar';
      exitButton.textContent = 'Fechar aba';
    });
    dialog.showModal();
    continueButton.focus();
    return dialog;
  }

  window.AprincarRoundSession = { batchSize, restore, save, offer };
})();
