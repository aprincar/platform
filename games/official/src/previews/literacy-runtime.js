(() => {
  const get = (id) => document.getElementById(id);
  const catalog = literacyDraft;
  if (validateLiteracyCatalog(catalog).length) throw new Error('Invalid literacy catalog');
  const player = createPedagogicalAudio(catalog.clips);
  const choices = get('choices');
  const actions = get('actions');
  const slots = get('slots');
  const feedback = get('feedback');
  const picture = get('word-picture');
  const progressLabel = get('round-progress');
  const meter = get('round-meter');
  let listeningControls;
  let listeningEvidencePending = false;
  let audioOperation = 0;
  function showProgress(index, total) {
    progressLabel.hidden = false;
    progressLabel.textContent = 'Atividade ' + (index + 1) + ' de ' + total;
    meter.hidden = false;
    meter.max = total;
    meter.value = index + 1;
  }
  function hideProgress() {
    progressLabel.hidden = true;
    meter.hidden = true;
  }
  let wordIndex = 0;
  let fromContext = false;
  let listeningIndex = 0;
  let listeningOrder = [];
  let family = catalog.families[0];
  const inFamily = items => items.filter(item => item.family === family);
  let listening;
  let mode = 'explore';
  let word;
  let wordPending = null;
  let wordConfirmed = false;
  let muted = false;
  let hostMuted = false;
  const fixedMode = document.querySelector('main').dataset.fixedMode;
  const assessmentEnabled = document.querySelector('main').dataset.assessment === 'true';
  const host = createLiteracyHost(window.aprincar);
  const evidence = createLiteracyEvidence(window.aprincar, {
    enabled: assessmentEnabled,
    mode: fixedMode, host, catalog,
  });
  let view = 0;
  const button = (parent, label, handler, disabled = false) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.disabled = disabled;
    element.addEventListener('click', handler);
    parent.append(element);
    return element;
  };
  const say = (message) => { feedback.textContent = message; };
  async function confirmEvidence(event, onConfirmed, stillRelevant = () => true) {
    if (!assessmentEnabled) { onConfirmed(); return; }
    const current = view;
    say('Guardando sua resposta…');
    const accepted = await evidence.record(event);
    if (current !== view || !stillRelevant()) return;
    if (!accepted && evidence.wasRecorded(event)) {
      onConfirmed();
      say('Esta atividade já tinha registro. Você pode continuar.');
      return;
    }
    if (!accepted) {
      say('Não foi possível guardar. Tente novamente ou peça ajuda a um adulto.');
      const retry = button(actions, 'Tentar guardar novamente', () => {
        retry.remove();
        void confirmEvidence(event, onConfirmed, stillRelevant);
      });
      retry.focus();
      return;
    }
    onConfirmed();
  }
  const audioFeedback = (result) => {
    if (result.status === 'muted') say('O áudio está silenciado.');
    else if (result.status === 'unavailable') say('Gravação ainda não aprovada. Você pode explorar visualmente.');
    else if (result.status === 'played') say('Som reproduzido.');
  };
  function showExplore() {
    get('heading').textContent = 'Explore os sons';
    get('instruction').textContent = 'Toque nas peças para descobrir.';
    hideProgress();
    for (const [title, items] of [
      ['Nome da letra', inFamily(catalog.letters)],
      ['Som na palavra', inFamily(catalog.phonemes)],
      ['Sílabas', inFamily(catalog.syllables)],
    ]) {
      const group = document.createElement('div');
      group.className = 'sound-group';
      const heading = document.createElement('h3');
      heading.textContent = title;
      group.append(heading);
      const tiles = document.createElement('div');
      tiles.className = 'sound-tiles';
      group.append(tiles);
      choices.append(group);
      for (const item of items) {
        const label = item.kind === 'phoneme-in-context' ? item.label + ' em ' + item.context : item.label;
        const tile = button(tiles, label, async () => {
          const current = view;
          const operation = ++audioOperation;
          for (const previous of choices.querySelectorAll('[data-playing]')) previous.removeAttribute('data-playing');
          tile.dataset.playing = 'true';
          say('Escutando…');
          const result = await player.play(item.audioId);
          tile.removeAttribute('data-playing');
          if (current === view && operation === audioOperation) {
            audioFeedback(result);
            if (assessmentEnabled && result.status === 'played') {
              void confirmEvidence({ targetId: item.id, result: 'observed', playback: result }, () => audioFeedback(result), () => operation === audioOperation);
            }
          }
        });
        tile.setAttribute('aria-label', item.kind === 'syllable' ? item.label : title + ': ' + label);
      }
    }
  }
  function showListening() {
    get('heading').textContent = 'Ouça e encontre';
    get('instruction').textContent = 'Escute o som e depois escolha uma sílaba.';
    const items = inFamily(catalog.syllables);
    if (!listeningOrder.length) listeningOrder = createListeningOrder(items);
    const index = listeningIndex;
    showProgress(index, items.length);
    const target = items.find(item => item.id === listeningOrder[index]);
    const challenge = createAuditoryChallenge(items, target.id);
    listening = createListeningSession(challenge, player);
    const options = challenge.options.map(id => {
      const item = items.find(candidate => candidate.id === id);
      return button(choices, item.label, () => {
        const result = listening.choose(item.id);
        if (result === 'unassessed') return;
        for (const option of options) option.disabled = true;
        replay.disabled = true;
        listeningEvidencePending = true;
        const event = { targetId: target.id, result, attempts: listening.state.attempts,
          audioReplayed: listening.state.audioReplayed,
          playback: { status: 'played', clipId: challenge.audioId } };
        void confirmEvidence(event, () => {
          listeningEvidencePending = false;
          say(result === 'success' ? 'Muito bem!' : 'Escute mais uma vez e tente de novo.');
          replay.disabled = listening.state.complete;
          if (result === 'success') {
            const last = listeningIndex === listeningOrder.length - 1;
            button(actions, last ? 'Explorar outra vez' : 'Próximo som', () => {
              if (last) {
                listeningIndex = 0;
                listeningOrder = createListeningOrder(items);
              } else listeningIndex++;
              changeMode('listen');
              get('heading').focus();
            }).focus();
            if (last) say('Muito bem! Você explorou todos os sons desta família.');
          }
        });
      }, true);
    });
    const replay = button(actions, 'Ouvir som', async () => {
      const current = view;
      const operation = ++audioOperation;
      const session = listening;
      say('Escutando…');
      for (const option of options) option.disabled = true;
      replay.disabled = true;
      const result = await session.listen();
      if (current !== view || operation !== audioOperation) return;
      replay.disabled = session.state.complete;
      for (const option of options) option.disabled = !session.state.ready;
      audioFeedback(result);
      if (session.state.ready) options[0]?.focus();
    });
    replay.classList.add('primary');
    listeningControls = { options, replay };
    say('Toque em Ouvir som para começar.');
  }
  function showWord(focusPieceId) {
    const item = inFamily(catalog.words)[wordIndex];
    get('heading').textContent = 'Monte a palavra';
    const clue = fromContext && !word.state.complete ? contextAssembly.clues[item.id] : null;
    get('instruction').textContent = clue || (fromContext
      ? 'Leiam juntos. Depois, escrevam a palavra no papel e inventem uma frase.'
      : 'Encontre as sílabas de ' + item.label + '.');
    get('word-model').hidden = Boolean(clue);
    get('word-model').textContent = clue ? '' : item.label;
    get('panel').dataset.practice = fromContext ? contextAssembly.skill : literacySkills.word;
    showProgress(wordIndex, inFamily(catalog.words).length);
    const illustration = literacyIllustration(item.id);
    picture.hidden = !illustration;
    if (illustration) picture.src = illustration;
    // The adjacent clue is also accessible without the illustration.
    picture.alt = clue ? '' : item.label;
    slots.hidden = false;
    slots.replaceChildren();
    choices.replaceChildren();
    actions.replaceChildren();
    const state = word.state;
    for (let i = 0; i < word.challenge.expectedLabels.length; i++) {
      const element = document.createElement('span');
      element.className = 'slot';
      const label = word.challenge.pieces.find(piece => piece.id === state.selected[i])?.label;
      element.textContent = label ?? '…';
      element.dataset.filled = String(Boolean(label));
      element.setAttribute('aria-label', 'Posição ' + (i + 1) + ': ' + (label ?? 'vazia'));
      slots.append(element);
    }
    for (const piece of word.challenge.pieces) {
      const element = button(choices, piece.label, () => {
        if (word.select(piece.id)) {
          say('');
          showWord(piece.id);
        }
      }, Boolean(wordPending) || state.complete || state.selected.includes(piece.id) || state.selected.length === word.challenge.expectedLabels.length);
      element.dataset.pieceId = piece.id;
    }
    const undo = button(actions, 'Desfazer', () => {
      word.undo(); say(''); showWord();
      const next = choices.querySelector('button:not(:disabled)');
      const undoButton = actions.firstElementChild;
      (undoButton && !undoButton.disabled ? undoButton : next)?.focus();
    }, Boolean(wordPending) || state.complete || !state.selected.length);
    const confirm = button(actions, 'Conferir', () => {
      const result = word.submit();
      if (result === 'unassessed') return;
      wordPending = { targetId: item.id, result, attempts: word.state.attempts };
      showWord();
      void confirmEvidence(wordPending, () => {
        wordPending = null;
        wordConfirmed = result === 'success';
        say(result === 'success' ? 'Muito bem! Você montou a palavra.' : 'Experimente outra ordem.');
        showWord();
        if (result === 'success') actions.lastElementChild?.focus();
        else actions.firstElementChild?.focus();
      });
    }, Boolean(wordPending) || !state.canSubmit);
    confirm.classList.add('primary');
    // Only the unscored preview may offer the new exercise. Move to a
    // different target before hiding the model to avoid disclosing it.
    if (!assessmentEnabled && !state.complete && !state.selected.length && !state.attempts) {
      button(actions, fromContext ? 'Usar modelo' : 'Jogar sem modelo', () => {
        fromContext = !fromContext;
        if (fromContext) wordIndex = (wordIndex + 1) % inFamily(catalog.words).length;
        startWord();
        say(fromContext ? 'Use a pista e monte a palavra.' : 'Observe a palavra e escolha as sílabas.');
        get('heading').focus();
      });
    }
    if (state.complete && !wordPending && (!assessmentEnabled || wordConfirmed)) button(actions, 'Próxima palavra', () => {
      wordIndex = (wordIndex + 1) % inFamily(catalog.words).length;
      startWord();
      say('');
      get('heading').focus();
    }).classList.add('primary');
    if (focusPieceId) {
      const next = Array.from(choices.children).find(element => !element.disabled);
      (next || (!confirm.disabled ? confirm : undo)).focus();
    }
  }
  function startWord() {
    wordPending = null;
    wordConfirmed = false;
    const item = inFamily(catalog.words)[wordIndex];
    const distractors = inFamily(catalog.syllables).map(part => part.label).filter(label => !item.syllables.includes(label));
    word = createWordSession(item, distractors.slice(0, 2));
    showWord();
  }
  function changeMode(next) {
    view++;
    audioOperation++;
    listening?.cancel();
    listeningControls = undefined;
    listeningEvidencePending = false;
    player.stop();
    mode = next;
    if (mode !== 'word') {
      fromContext = false;
      delete get('panel').dataset.practice;
    }
    get('panel').dataset.mode = mode;
    get('word-model').hidden = true;
    // Listening starts with the audio control, then the answer choices.
    if (mode === 'listen') choices.before(actions);
    else choices.after(actions);
    for (const element of document.querySelectorAll('[data-mode]')) {
      element.setAttribute('aria-pressed', String(element.dataset.mode === mode));
    }
    slots.hidden = true;
    picture.hidden = true;
    picture.removeAttribute('src');
    slots.replaceChildren();
    choices.replaceChildren();
    actions.replaceChildren();
    say('');
    if (mode === 'explore') showExplore();
    else if (mode === 'listen') showListening();
    else startWord();
  }
  for (const item of catalog.families) {
    const element = document.createElement('option');
    element.value = item;
    element.textContent = item;
    get('family').append(element);
  }
  get('family').addEventListener('change', () => {
    family = get('family').value;
    wordIndex = 0;
    listeningIndex = 0;
    listeningOrder = [];
    changeMode(mode);
  });
  for (const element of document.querySelectorAll('[data-mode]')) {
    element.addEventListener('click', () => { changeMode(element.dataset.mode); get('heading').focus(); });
  }
  function applyMute() {
    audioOperation++;
    if (mode === 'listen') listening?.cancel();
    const effective = muted || hostMuted;
    player.setMuted(effective);
    get('mute').disabled = hostMuted;
    get('mute').setAttribute('aria-pressed', String(effective));
    get('mute').textContent = hostMuted ? 'Áudio silenciado pelo aplicativo' : muted ? 'Ativar áudio' : 'Silenciar áudio';
    for (const tile of choices.querySelectorAll('[data-playing]')) tile.removeAttribute('data-playing');
    if (mode === 'listen' && listeningControls) {
      // Keep the same challenge, attempts and completed state. Only revoke playback readiness.
      for (const option of listeningControls.options) option.disabled = true;
      listeningControls.replay.disabled = listening.state.complete || listeningEvidencePending;
      if (!listening.state.complete && !listeningEvidencePending) say(effective ? 'O áudio está silenciado.' : 'Toque em Ouvir som para continuar.');
    } else if (mode === 'explore') {
      say(effective ? 'O áudio está silenciado.' : 'Toque nas peças para descobrir.');
    }
  }
  window.AprincarAudio = { setMuted(value) { hostMuted = Boolean(value); applyMute(); } };
  get('mute').addEventListener('click', () => { muted = !muted; applyMute(); });
  window.addEventListener('pagehide', () => { listening?.cancel(); player.stop(); void host.finish(); });
  if (fixedMode) {
    document.querySelector('nav').hidden = true;
    changeMode(fixedMode);
    void host.start(fixedMode);
  } else changeMode('explore');
})();
