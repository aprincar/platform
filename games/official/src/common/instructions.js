// Replay the exact public challenge: independently reviewed embedded audio
// first, then a local Brazilian device voice. Never synthesize assessment
// phonemes, contact a remote voice, capture audio, or pass a child's data.
(() => {
  const reviewed = window.APRINCAR_REVIEWED_INSTRUCTIONS || {};
  const player = typeof createPedagogicalAudio === 'function' ? createPedagogicalAudio(reviewed) : null;
  let generation = 0;
  let current = null;
  let startTimer;
  let resetReplay = () => {};
  const unavailable = 'Voz em português do Brasil indisponível. Peça ajuda a um adulto.';
  const muted = 'Som silenciado. Ative o som no topo.';

  function stop() {
    generation++;
    clearTimeout(startTimer);
    player?.stop();
    if (current) {
      current = null;
      try { window.speechSynthesis?.cancel(); } catch {}
    }
    resetReplay();
  }
  function speakLocal(text, notify, token) {
    if (token !== generation) return;
    try {
      const speech = window.speechSynthesis;
      const voice = speech?.getVoices().find(candidate =>
        candidate.localService === true && candidate.lang?.toLowerCase().replaceAll('_', '-') === 'pt-br');
      if (!voice || !window.SpeechSynthesisUtterance || !text.trim()) {
        notify(unavailable);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = 'pt-BR';
      utterance.rate = 0.85;
      current = utterance;
      utterance.onstart = () => {
        if (token === generation) clearTimeout(startTimer);
      };
      utterance.onend = () => {
        if (token !== generation) return;
        clearTimeout(startTimer);
        current = null;
      };
      utterance.onerror = () => {
        if (token !== generation) return;
        clearTimeout(startTimer);
        current = null;
        notify(unavailable);
      };
      startTimer = setTimeout(() => {
        if (token !== generation) return;
        stop();
        notify(unavailable);
      }, 2500);
      speech.speak(utterance);
    } catch {
      stop();
      notify(unavailable);
    }
  }
  function speak(text, notify) {
    stop();
    if (window.AprincarAudio?.isMuted()) {
      notify(muted);
      return;
    }
    const token = generation;
    if (player && Object.hasOwn(reviewed, text)) {
      // Only the exact current string can select a clip. An unavailable or
      // cancelled recording never becomes evidence of learning.
      void player.play(text).then(result => {
        if (token !== generation || result.status === 'played' || result.status === 'cancelled') return;
        if (window.AprincarAudio?.isMuted()) return;
        speakLocal(text, notify, token);
      }).catch(() => speakLocal(text, notify, token));
      return;
    }
    speakLocal(text, notify, token);
  }
  function createReplayButton(readText, notify, clearNotice = () => {}) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'aprincar-instruction-replay';
    button.setAttribute('aria-label', 'Ouvir desafio');
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></svg><span>Ouvir</span>';
    const label = button.querySelector('span');
    resetReplay = () => {
      label.textContent = 'Ouvir';
      button.removeAttribute('aria-description');
      button.removeAttribute('title');
      clearNotice();
    };
    button.addEventListener('click', () => {
      speak(readText(), message => {
        // The game may already display a useful pedagogical hint. Provide a
        // visible and accessible audio status on the separate button anyway.
        label.textContent = message === muted ? 'Sem som' : 'Sem voz';
        button.setAttribute('aria-description', message);
        button.title = message;
        notify(message);
      });
    });
    return button;
  }
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.AprincarInstructions = { createReplayButton, stop };
})();
