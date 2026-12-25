// Optional replay of the current, public game instruction. A local Brazilian
// voice may work offline; absence is explicit. Never synthesize assessment
// phonemes, use a remote voice, capture audio, or pass a child's data.
(() => {
  let generation = 0;
  let current = null;
  let startTimer;
  function stop() {
    generation++;
    clearTimeout(startTimer);
    if (!current) return;
    current = null;
    try { window.speechSynthesis?.cancel(); } catch {}
  }
  function speak(text, notify) {
    stop();
    if (window.AprincarAudio?.isMuted()) {
      notify('Som silenciado. Ative o som no topo.');
      return;
    }
    const unavailable = 'Voz em português do Brasil indisponível. Peça ajuda a um adulto.';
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
      const token = generation;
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
  function createReplayButton(readText, notify, clearNotice = () => {}) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'aprincar-instruction-replay';
    button.setAttribute('aria-label', 'Ouvir desafio');
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></svg><span>Ouvir</span>';
    button.addEventListener('click', () => {
      clearNotice();
      speak(readText(), notify);
    });
    return button;
  }
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.AprincarInstructions = { createReplayButton, stop };
})();
