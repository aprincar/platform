// Trem dos Padrões — um único conjunto de opções suporta tap ou drag.
(() => {
  const { C, FONT } = window.AprincarConstants;
  const PALETTE = [C.purple, C.coral, C.sun, C.leaf, C.sky];
  // White on purple, dark ink on the brighter colors; the symbol still matters independently of color.
  const symbolInk = color => color === C.purple ? '#ffffff' : '#111827';
  const TOKEN_COLORS = { '●': 0, '▲': 1, '■': 2, '◆': 3, '★': 4 };
  const TOKEN_NAMES = { '●': 'círculo', '▲': 'triângulo', '■': 'quadrado', '◆': 'losango', '★': 'estrela' };

  // The same symbol can have another color on a later train. Shape alone
  // remains sufficient to complete or construct a repeating unit.
  function tokenColor(token, level) {
    return PALETTE[(TOKEN_COLORS[token] + level - 1) % PALETTE.length];
  }

  // A child chooses the first unit. Any ordering of distinct symbols works.
  // Keep the first conflict to guide a correction without replacing a piece.
  function conflict(pieces, size) {
    for (let i = 0; i < pieces.length; i++) {
      if (i < size) {
        const first = pieces.indexOf(pieces[i]);
        if (first < i) return [first, i];
      } else if (pieces[i] !== pieces[i % size]) return [i % size, i];
    }
    return [];
  }

  const style = document.createElement('style');
  style.textContent = `
    .pattern-switch,.pattern-maker button{line-height:1.2;font-family:inherit;font-size:16px;font-weight:700;min-height:46px;min-width:46px;border:2px solid #a7c0ee;border-radius:15px;color:#1745a5;background:#fff;cursor:pointer;touch-action:manipulation;pointer-events:auto}
    .pattern-switch{position:fixed;z-index:3;transform:translate(-50%,-50%);padding:6px 16px;width:max-content}
    body:has(.aprincar-game-feedback[data-instruction-notice]) .pattern-switch{left:auto!important;right:10px;transform:translateY(-50%);padding:4px 6px;width:104px;font-size:14px}
    body:has(.pattern-switch:not([hidden])) .aprincar-game-feedback-area{right:120px}
    body:has(.pattern-switch:not([hidden])) .aprincar-game-feedback[data-instruction-notice]{padding:4px;font-size:13px;line-height:1.15}
    .pattern-maker .pattern-actions button:focus-visible{outline-offset:-4px;outline-color:#14213f}
    .pattern-maker .pattern-actions button:last-child:focus-visible:not([aria-disabled="true"]){outline-color:#fff}
    .pattern-switch:focus-visible,.pattern-maker button:focus-visible{outline:3px solid #14213f;outline-offset:2px}
    .pattern-maker{position:fixed;inset-inline:0;display:grid;grid-template-rows:minmax(0,1fr) auto auto;place-items:center;gap:clamp(10px,2.5vh,24px);padding:8px 12px 12px;z-index:3;overflow:auto;--piece:clamp(40px,min(13vw,8vh),76px);--choice:clamp(52px,16vw,76px)}
    .pattern-groups,.pattern-group,.pattern-actions,.pattern-palette{display:flex;align-items:center;justify-content:center;gap:clamp(10px,2.8vw,18px)}
    .pattern-groups{flex-direction:column;gap:clamp(10px,2vh,20px)}
    .pattern-group{gap:6px;border-bottom:3px solid #94a3b8;padding-bottom:4px}
    .pattern-maker [data-pattern-slot]{position:relative;display:grid;place-items:center;width:var(--piece);height:var(--piece);border:2px dashed #7688a6;border-radius:24%;background:#fff;color:#1745a5;font-weight:800;font-size:calc(var(--piece) * .58);line-height:1}
    .pattern-maker [data-pattern-slot]::after{content:"";position:absolute;bottom:-6px;left:12%;width:76%;height:6px;background:radial-gradient(circle at 3px 3px,#526680 3px,transparent 3px),radial-gradient(circle at calc(100% - 3px) 3px,#526680 3px,transparent 3px)}
    .pattern-maker [data-pattern-slot][aria-current]{border:3px solid #1d4ed8;background:#eaf2ff}
    .pattern-maker [data-pattern-slot][data-filled]{border:0}
    .pattern-maker [data-pattern-slot][data-cue]{outline:3px solid #854d0e;outline-offset:1px}
    .pattern-maker .pattern-palette button{display:grid;place-items:center;width:var(--choice);height:var(--choice);min-width:0;border-radius:50%;padding:0;line-height:1;border:none;font-size:calc(var(--choice) * .54)}
    .pattern-actions button{padding:8px 16px;min-width:115px}
    .pattern-actions button:last-child{background:#1d4ed8;color:#fff;border-color:#1d4ed8}
    .pattern-maker button:disabled{cursor:default;opacity:.47}
    .pattern-actions button:disabled,.pattern-actions button[aria-disabled="true"]{opacity:1;background:#e2e8f0;color:#475569;border-color:#cbd5e1}
    @media(max-width:360px) and (max-height:600px){
      .pattern-maker{--piece:38px;padding-block:6px 8px;gap:10px}
    }
    @media(orientation:landscape){
      .pattern-maker{--piece:clamp(28px,calc((100vw - 130px) / 9),72px)}
      .pattern-groups{flex-direction:row;gap:16px}
    }
    @media(orientation:landscape) and (max-height:460px){
      .pattern-maker{--choice:clamp(46px,17vh,62px);--piece:clamp(21px,calc((100vw - 340px) / 9),49px);grid-template-columns:minmax(0,1fr) auto;grid-template-rows:1fr 1fr;padding:0 10px;gap:4px 10px}
      .pattern-groups{grid-row:1/3;gap:10px}
      .pattern-group{gap:4px}
      .pattern-actions,.pattern-palette{gap:9px}
      .pattern-maker .pattern-palette button:focus-visible{outline:3px solid #fff;outline-offset:-5px;box-shadow:inset 0 0 0 3px #14213f}
      .pattern-actions button{padding:6px 9px;min-width:99px;min-height:44px}
    }
  `;
  document.head.append(style);

  function paintPiece(element, token, level) {
    element.textContent = token;
    element.style.backgroundColor = '';
    element.style.color = '';
    if (token) {
      const color = tokenColor(token, level);
      element.style.backgroundColor = '#' + color.toString(16).padStart(6, '0');
      element.style.color = symbolInk(color);
    }
  }

  function taskButton(layer, label, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pattern-switch';
    button.textContent = label;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', handler);
    layer.append(button);
    return button;
  }

  class MotifBuilder {
    constructor(scene) {
      this.scene = scene;
      this.size = scene.challenge.motif.length;
      this.pieces = [];
      this.options = shuffle(createSeededRandom(scene.challenge.seed + 17), Object.keys(TOKEN_NAMES)).slice(0, 4);
      this.layer = document.createElement('div');
      this.layer.addEventListener('keydown', event => {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      });
      this.layer.innerHTML = `
        <section class="pattern-maker" aria-label="Criar meu padrão">
          <div class="pattern-groups" role="group" aria-label="Peças do trem"></div>
          <div class="pattern-palette" role="group" aria-label="Peças para criar o padrão"></div>
          <div class="pattern-actions">
            <button type="button">Desfazer</button>
            <button type="button">Conferir</button>
          </div>
          <span aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></span>
        </section>`;
      this.panel = this.layer.querySelector('.pattern-maker');
      this.live = this.layer.querySelector('[aria-live]');
      const train = this.layer.querySelector('.pattern-groups');
      this.slots = [];
      for (let i = 0; i < 3; i++) {
        const row = document.createElement('div');
        row.className = 'pattern-group';
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', 'Grupo ' + (i + 1));
        train.append(row);
        for (let j = 0; j < this.size; j++) {
          const cell = document.createElement('span');
          cell.setAttribute('role', 'img');
          cell.setAttribute('data-pattern-slot', '');
          this.slots.push(cell);
          row.append(cell);
        }
      }
      this.buttons = this.options.map(token => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', 'Usar ' + TOKEN_NAMES[token]);
        paintPiece(button, token, scene.level);
        button.addEventListener('click', () => {
          if (scene.builder !== this || scene.locked || this.pieces.length >= this.slots.length) return;
          this.pieces.push(token);
          this.refresh();
          if (this.pieces.length === this.slots.length) {
            (this.check.disabled ? this.undo : this.check).focus({preventScroll:true});
          }
        });
        this.layer.querySelector('.pattern-palette').append(button);
        return button;
      });
      [this.undo, this.check] = this.layer.querySelectorAll('.pattern-actions button');
      this.undo.addEventListener('click', () => {
        if (scene.builder !== this || scene.locked || !this.pieces.length) return;
        this.pieces.pop();
        this.refresh();
        if (!this.pieces.length) this.buttons[0].focus({preventScroll:true});
      });
      this.check.addEventListener('click', event => {
        if (scene.builder !== this || scene.locked || this.pieces.length !== this.slots.length || this.check.disabled) return;
        const valid = !conflict(this.pieces, this.size).length;
        this.lastSubmission = this.pieces.join('');
        scene.submitResult(valid, { interaction: event.detail === 0 ? 'keyboard' : 'tap' });
      });
      this.back = taskButton(this.layer, 'Completar lacuna', () => {
        if (scene.builder === this && !scene.locked && !this.pieces.length && !scene.attempts) scene.returnToGap();
      });
      document.body.append(this.layer);
      scene.patternControls = this.layer;
      scene.promptText.setText(this.size === 2
        ? 'Escolha duas peças diferentes. Repita a dupla duas vezes.'
        : 'Escolha três peças diferentes. Repita o trio duas vezes.');
      window.__APRINCAR_GAME_STATE__ = {
        mode: 'pattern', variant: 'train', familyId: 'logic', level: scene.level,
        objective: 'Construir um grupo de peças diferentes e repetir a regra.',
        attempts: 0, inputReady: true, targets: []
      };
      this.resize();
      this.refresh();
      this.buttons[0].focus({preventScroll:true});
    }

    resize() {
      const {width, height, portrait, stage, footer} = this.scene.layout;
      if (!this.scene.embeddedHud) {
        this.scene.promptText.setFontSize(width < 380 ? 17 : width < 500 ? 19 : 23);
        this.scene.statusText.setFontSize(width < 500 ? 15 : 17);
      }
      if (!portrait && height <= 460) {
        this.panel.style.setProperty('--choice', Math.max(44, Math.min(62, (stage.bottom - stage.top) / 2 - 2)) + 'px');
      } else this.panel.style.removeProperty('--choice');
      this.panel.style.top = stage.top + 'px';
      this.panel.style.bottom = height - stage.bottom + 'px';
      this.back.style.left = footer.x + 'px';
      this.back.style.top = footer.y + 'px';
      this.scene.updateState({viewport: {width, height, portrait}});
    }

    refresh() {
      const {scene, pieces, size} = this;
      const full = pieces.length === this.slots.length;
      this.back.hidden = Boolean(scene.attempts || pieces.length || scene.locked);
      this.buttons.forEach(button => { button.disabled = full || scene.locked; });
      this.undo.disabled = scene.locked || !pieces.length;
      // Do not blur the action that started the pending save. The click handler
      // still rejects every activation while locked, including keyboard repeats.
      this.check.disabled = scene.locked
        ? document.activeElement !== this.check
        : !full || pieces.join('') === this.lastSubmission;
      if (scene.locked) this.check.setAttribute('aria-disabled', 'true');
      else this.check.removeAttribute('aria-disabled');
      const issue = conflict(pieces, size);
      const cue = scene.roundVisualCueShown && !scene.locked;
      const marked = issue.length ? issue : pieces.length >= size && !full ? [pieces.length % size, pieces.length] : [];
      this.slots.forEach((slot, index) => {
        const token = pieces[index];
        paintPiece(slot, token, scene.level);
        slot.toggleAttribute('data-filled', Boolean(token));
        slot.toggleAttribute('data-cue', cue && marked.includes(index));
        slot.setAttribute('aria-label', 'Peça ' + (index % size + 1) + ': ' + (TOKEN_NAMES[token] || 'vazia'));
        if (index === pieces.length) {
          slot.textContent = '?';
          slot.setAttribute('aria-current', 'step');
        } else slot.removeAttribute('aria-current');
      });
      const group = Math.floor(pieces.length / size) + 1;
      const place = pieces.length % size + 1;
      this.live.textContent = full ? 'Trem completo. Confira ou desfaça.' : 'Grupo ' + group + ', peça ' + place + '.';
      if (cue && marked.length) {
        this.live.textContent += ' Compare o grupo 1, peça ' + (marked[0] + 1) +
          ', com o grupo ' + (Math.floor(marked[1] / size) + 1) + ', peça ' + (marked[1] % size + 1) + '.';
      }
      if (!scene.attempts && !scene.locked && !scene.gameFeedback?.hasAttribute('data-instruction-notice')) {
        scene.statusText.setText(full ? 'Que grupo se repete?' : '');
      }
      if (scene.attempts && !scene.locked) {
        scene.statusText.setText(cue && marked.length
          ? (marked[1] < size ? 'Troque uma das peças marcadas.' : 'Compare as peças marcadas.')
          : 'Confira a ordem das peças.');
      }
      scene.updateState({challenge: { type: 'pattern-construction', patternLength: size,
        sequence: [...pieces], options: this.options }, visualCueShown: scene.roundVisualCueShown });
    }
  }

  class PatternPlayScene extends window.AprincarBaseScene {
    clearPatternControls() {
      this.patternControlObserver?.disconnect();
      this.patternControls?.remove();
      this.patternControls = null;
      this.patternSwitch = null;
      this.patternControlTargets = [];
    }

    createPatternControls(sequence) {
      const focused = this.patternControls?.contains(document.activeElement);
      const selected = focused ? document.activeElement.getAttribute('aria-label') : null;
      this.clearPatternControls();
      const layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      const description = document.createElement('p');
      description.setAttribute('aria-label', 'Peças do trem');
      const spoken = sequence.map(token => TOKEN_NAMES[token] || token);
      spoken.splice(this.challenge.missingIndex, 0, 'espaço vazio');
      description.textContent = `Peças do trem: ${spoken.join(', ')}. Falta uma peça.`;
      description.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      const choices = document.createElement('div');
      choices.setAttribute('role', 'group');
      choices.setAttribute('aria-label', 'Opções do padrão');
      choices.style.cssText = 'position:fixed;inset:0;pointer-events:none';
      layer.append(description, choices);
      document.body.append(layer);
      this.patternControls = layer;
      this.patternChoices = choices;
      this.patternSwitch = taskButton(layer, 'Criar meu padrão', () => {
        if (this.locked || this.patternRenderPending || this.attempts) return;
        window.AprincarInstructions.stop();
        this.clearPatternControls();
        this.removeWagons();
        this.builder = new MotifBuilder(this);
      });
      this.patternSwitch.hidden = Boolean(this.attempts || this.locked);
      this.patternControlTargets = [];
      this.patternControlObserver = new ResizeObserver(() => this.positionPatternControls());
      this.patternControlObserver.observe(this.game.canvas);
      if (!this.patternControlCleanupRegistered) {
        this.patternControlCleanupRegistered = true;
        this.events.once('shutdown', () => { this.clearPatternControls(); this.patternControlCleanupRegistered = false; });
        this.events.once('destroy', () => this.clearPatternControls());
      }
      return { focused, selected };
    }

    addPatternControl(token, x, y, size) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', `Escolher ${TOKEN_NAMES[token] || token}`);
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:50%;pointer-events:none';
      button.addEventListener('focus', () => { button.style.outline = '3px solid #14213f'; button.style.boxShadow = '0 0 0 6px #fff'; });
      button.addEventListener('blur', () => { button.style.outline = ''; button.style.boxShadow = ''; });
      button.addEventListener('click', () => {
        if (this.locked || this.patternRenderPending) return;
        this.updateState({ lastGesture: 'keyboard' });
        this.submitResult(token === this.challenge.answer, {
          selected: token, target: this.challenge.answer, interaction: 'keyboard'
        });
      });
      this.patternChoices.append(button);
      this.patternControlTargets.push({ button, x, y, size });
    }

    positionPatternControls() {
      if (!this.patternControlTargets) return;
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      if (this.patternSwitch) {
        this.patternSwitch.style.left = rect.left + this.layout.footer.x * sx + 'px';
        this.patternSwitch.style.top = rect.top + this.layout.footer.y * sy + 'px';
      }
      for (const { button, x, y, size } of this.patternControlTargets) {
        Object.assign(button.style, { left: `${rect.left + (x - size / 2) * sx}px`,
          top: `${rect.top + (y - size / 2) * sy}px`, width: `${size * sx}px`, height: `${size * sy}px` });
      }
    }

    recordEvidence(ok, metadata = {}) {
      return this.recordOutcome(ok ? 'success' : 'failure', {
        ...metadata,
        assessment: this.builder ? 'pattern-construction' : 'pattern-gap',
        patternLength: this.challenge.motif.length,
        scaffold: this.roundVisualCueShown
      }, { skillId: patternSkillFor(this.challenge) });
    }

    clearPatternHint() {
      this.patternHintObserver?.disconnect();
      this.patternHintLayer?.remove();
      this.patternHintLayer = null;
    }

    async submitResult(ok, metadata = {}) {
      if (this.locked) return;
      if (this.patternSwitch) this.patternSwitch.hidden = true;
      const submission = super.submitResult(ok, metadata);
      this.builder?.refresh();
      if (!await submission) return;
      if (this.builder) {
        this.builder.refresh();
        if (ok) this.statusText.setText('Isso! Você repetiu o grupo.');
        else this.builder.undo.focus({preventScroll:true});
        return;
      }
      if (this.patternRenderPending) this.updateState({ inputReady: false });
      if (!this.statusText?.active) return;
      this.statusText.setText(ok ? `Isso! Repete de ${this.challenge.motif.length} em ${this.challenge.motif.length}.`
        : this.patternHintLayer ? 'Veja o grupo que se repete.' : 'Olhe o começo do trem.');
    }

    showRoundAssistance() {
      if (this.builder) {
        this.roundVisualCueShown = true;
        this.builder.refresh();
        return;
      }
      if (this.patternHintLayer) return;
      const { carWidth, carHeight, railY, positions, missingIndex } = this.patternGeometry;
      const motifLength = this.challenge.motif.length;
      const layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      layer.setAttribute('aria-hidden', 'true');
      const units = [];
      // Outline each contiguous part of a repetition; never cover the gap.
      for (let start = 0; start < positions.length; start += motifLength) {
        const end = Math.min(start + motifLength, positions.length);
        let first = start;
        while (first < end) {
          if (first === missingIndex) { first++; continue; }
          let last = first;
          while (last + 1 < end && last + 1 !== missingIndex) last++;
          const count = last - first + 1;
          const bar = document.createElement('span');
          bar.dataset.patternUnit = String(units.length + 1);
          bar.dataset.complete = String(count === motifLength);
          bar.style.cssText = 'position:absolute;pointer-events:none;box-sizing:border-box;border:3px ' +
            (count === motifLength ? 'solid' : 'dashed') + ' #166534;border-bottom:0;border-radius:5px 5px 0 0';
          layer.append(bar);
          units.push({bar, left: positions[first] - carWidth / 2,
            top: railY - carHeight / 2 - 14, width: positions[last] - positions[first] + carWidth});
          first = last + 1;
        }
      }
      if (units.length === 0) return;
      document.body.append(layer);
      this.roundVisualCueShown = true;
      this.patternHintLayer = layer;
      const position = () => {
        const rect = this.game.canvas.getBoundingClientRect();
        const sx = rect.width / this.scale.gameSize.width;
        const sy = rect.height / this.scale.gameSize.height;
        units.forEach(({bar, left, top, width}) => Object.assign(bar.style, {
          left: rect.left + left * sx + 'px', top: rect.top + top * sy + 'px',
          width: width * sx + 'px', height: 10 * sy + 'px'
        }));
      };
      this.patternHintObserver = new ResizeObserver(position);
      this.patternHintObserver.observe(this.game.canvas);
      position();
      if (!this.patternHintCleanupRegistered) {
        this.patternHintCleanupRegistered = true;
        this.events.once('shutdown', () => { this.clearPatternHint(); this.patternHintCleanupRegistered = false; });
        this.events.once('destroy', () => this.clearPatternHint());
      }
    }

    nextRound() {
      this.builder = null;
      this.clearPatternHint();
      this.patternGestures = [];
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generatePatternChallenge({ rng, seed, level: this.level });
      // A third choice limits guessing after the first introductory gap.
      if (this.level > 1 && this.challenge.options.length === 2) {
        const extras = Object.keys(TOKEN_NAMES).filter(token => !this.challenge.motif.includes(token));
        this.challenge.options = shuffle(rng, [...this.challenge.options, shuffle(rng, extras)[0]]);
      }
      this.promptGap();
      this.renderRound();
      this.observePatternViewport();
    }

    promptGap() {
      if (!this.embeddedHud) {
        this.promptText.setFontSize(23);
        this.statusText.setFontSize(17);
      }
      this.promptText.setText(this.challenge.missingIndex === this.challenge.sequence.length
        ? 'Qual peça continua o padrão?' : 'Qual peça falta no padrão?');
    }

    returnToGap() {
      window.AprincarInstructions.stop();
      this.clearPatternControls();
      this.builder = null;
      this.promptGap();
      this.renderRound();
      this.patternControlTargets[0].button.focus({preventScroll:true});
    }

    observePatternViewport() {
      if (this.patternViewportObserver) return;
      const parent = this.game.canvas.parentElement;
      if (!parent) return;
      // Some embedded browsers miss Phaser's window resize notification.
      // Observe the actual game surface, not the canvas we resize ourselves.
      this.patternViewportObserver = new ResizeObserver(() => {
        const { width, height } = parent.getBoundingClientRect();
        if (width <= 0 || height <= 0 ||
            (Math.abs(width - this.scale.width) < 1 && Math.abs(height - this.scale.height) < 1)) return;
        this.scale.getParentBounds();
        this.scale.refresh();
      });
      this.patternViewportObserver.observe(parent);
      const cleanup = () => {
        this.patternViewportObserver?.disconnect();
        this.patternViewportObserver = null;
      };
      this.events.once('shutdown', cleanup);
      this.events.once('destroy', cleanup);
    }

    onViewportResize() {
      if (this.builder) return this.builder.resize();
      if (!this.challenge || !this.roundGroup) return;
      const previous = window.__APRINCAR_GAME_STATE__;
      if (previous?.viewport?.width === this.layout.width &&
          previous?.viewport?.height === this.layout.height) return;

      // Rebuild only the visual objects. clearRound would reset learning
      // evidence, attempts, feedback, and the in-flight submission lock.
      const restoreHint = Boolean(this.patternHintLayer);
      this.clearPatternHint();
      this.removeWagons();
      this.renderRound(previous);
      if (restoreHint) this.showRoundAssistance();
    }

    removeWagons() {
      const cancelGesture = this.patternGestures.some(gesture => gesture.isDown);
      this.patternGestures.forEach(gesture => gesture.destroy());
      this.patternGestures = [];
      this.roundGroup.destroy(true);
      if (cancelGesture) {
        this.input.resetPointers();
        for (const pointer of this.input.manager.pointers) this.input.setDragState(pointer, 0);
      }
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
    }

    renderRound(previous = {}) {
      this.patternRenderPending = true;
      const layout = this.layout;
      const stage = layout.stage;
      const sequence = this.challenge.sequence || [];
      const options = this.challenge.options || [];
      const restoreFocus = this.createPatternControls(sequence);

      // In a short landscape iframe, a second vertical row falls under the
      // footer. Use the horizontal room for the train and choices side by side.
      const actualStageHeight = stage.bottom - stage.top;
      const compactLandscape = !layout.portrait && actualStageHeight < 230;
      const optionAreaWidth = compactLandscape
        ? options.length * Math.max(layout.touchTarget, 68) + Math.max(0, options.length - 1) * 12 + 8
        : stage.width;
      const trainWidth = compactLandscape ? stage.width - optionAreaWidth - 12 : stage.width;
      const stripTop = stage.top + 20;
      const stripHeight = window.AprincarLayout.clamp(
        stage.height * 0.28,
        120,
        layout.portrait ? 170 : 150
      );
      const railY = compactLandscape ? stage.top + actualStageHeight / 2 + 6 : stripTop + stripHeight * 0.55;
      const visibleCars = sequence.length;
      const availableWidth = trainWidth - 12;
      // Reserve the full hit area of the empty wagon before distributing
      // visible wagons, so the last symbol cannot be obscured by the slot.
      const minGap = 4;
      const carWidth = window.AprincarLayout.clamp(Math.min(
        (availableWidth - layout.touchTarget - minGap * visibleCars) / visibleCars,
        (availableWidth - 12 - minGap * visibleCars) / (visibleCars + 1)
      ), 18, layout.portrait ? 52 : 62);
      const carHeight = window.AprincarLayout.clamp(carWidth * 0.72, 24, 48);
      const targetSize = Math.max(layout.touchTarget, carWidth + 12);
      const gap = Math.max(minGap, (availableWidth - carWidth * visibleCars - targetSize) / visibleCars);
      const totalWidth = carWidth * visibleCars + targetSize + gap * visibleCars;
      const startX = stage.left + trainWidth / 2 - totalWidth / 2 + carWidth / 2;
      const missingIndex = this.challenge.missingIndex ?? sequence.length;
      const positions = Array.from({ length: visibleCars + 1 }, (_, index) =>
        startX + index * (carWidth + gap) + (index > missingIndex ? targetSize - carWidth : 0));
      this.patternGeometry = {startX, carWidth, carHeight, gap, railY, sequenceLength: visibleCars, positions, missingIndex};

      const track = this.add.graphics();
      track.lineStyle(layout.portrait ? 3 : 4, 0x94a3b8, 0.8);
      track.lineBetween(
        stage.left + 4,
        railY + carHeight * 0.46,
        stage.left + trainWidth - 4,
        railY + carHeight * 0.46
      );
      this.roundGroup.add(track);

      sequence.forEach((token, index) => {
        const positionIndex = index < missingIndex ? index : index + 1;
        const x = positions[positionIndex];
        const color = tokenColor(token, this.level);

        const wagon = this.add.graphics();
        wagon.fillStyle(color, 0.92);
        wagon.fillRoundedRect(
          x - carWidth / 2,
          railY - carHeight / 2,
          carWidth,
          carHeight,
          Math.min(10, carHeight * 0.2)
        );
        const symbol = this.add.text(x, railY, token, {
          fontFamily: FONT,
          fontSize: `${Math.round(window.AprincarLayout.clamp(carHeight * 0.56, 16, 28))}px`,
          fontStyle: 'bold',
          color: symbolInk(color)
        }).setOrigin(0.5);

        this.roundGroup.add([wagon, symbol]);
      });

      const targetX = positions[missingIndex] + (targetSize - carWidth) / 2;
      const targetY = railY;

      const targetGfx = this.add.graphics();
      targetGfx.fillStyle(0xe2e8f0, 0.78);
      targetGfx.fillRoundedRect(
        targetX - targetSize / 2,
        targetY - targetSize / 2,
        targetSize,
        targetSize,
        12
      );
      targetGfx.lineStyle(3, 0x8b5cf6, 0.75);
      targetGfx.strokeRoundedRect(
        targetX - targetSize / 2,
        targetY - targetSize / 2,
        targetSize,
        targetSize,
        12
      );
      const question = this.add.text(targetX, targetY, '?', {
        fontFamily: FONT,
        fontSize: `${Math.round(targetSize * 0.46)}px`,
        fontStyle: 'bold',
        color: '#64748b'
      }).setOrigin(0.5);

      this.roundGroup.add([targetGfx, question]);
      this.target('pattern-slot', targetX, targetY, targetSize, targetSize, 'drop-zone');

      const optionsTop = stripTop + stripHeight + 24;
      const optionBounds = compactLandscape
        ? { left: stage.right - optionAreaWidth, top: stage.top, width: optionAreaWidth, height: actualStageHeight }
        : { left: stage.left, top: optionsTop, width: stage.width,
          height: Math.max(layout.touchTarget + 24, stage.bottom - optionsTop - 12) };
      const optionSlots = window.AprincarLayout.row(options.length, optionBounds, {
        gap: layout.portrait || compactLandscape ? 12 : 18,
        minWidth: layout.touchTarget,
        maxWidth: layout.portrait ? 82 : 96
      });

      options.forEach((tokenValue, index) => {
        const slot = optionSlots[index];
        const color = tokenColor(tokenValue, this.level);
        const size = Math.max(layout.touchTarget, Math.min(slot.width, 82));
        const tokenContainer = this.add.container(slot.x, slot.y);
        const circle = this.add.circle(0, 0, size / 2, color);
        const tokenText = this.add.text(0, 0, tokenValue, {
          fontFamily: FONT,
          fontSize: `${Math.round(size * 0.46)}px`,
          fontStyle: 'bold',
          color: symbolInk(color)
        }).setOrigin(0.5);

        tokenContainer.add([circle, tokenText]);
        tokenContainer.setSize(size, size);
        this.roundGroup.add(tokenContainer);

        this.target(tokenValue, slot.x, slot.y, size, size, 'choice');
        this.target(tokenValue, slot.x, slot.y, size, size, 'drag-source');
        this.addPatternControl(tokenValue, slot.x, slot.y, size);

        const restore = () => {
          tokenContainer.x = slot.x;
          tokenContainer.y = slot.y;
          tokenContainer.setScale(1);
        };

        this.patternGestures.push(window.AprincarInputGestures.attachTapOrDrag(this, tokenContainer, {
          threshold: 10,
          onDragStart: () => {
            if (!this.locked) tokenContainer.setScale(1.06);
          },
          onDrag: (pointer) => {
            if (this.locked) return;
            tokenContainer.x = pointer.x;
            tokenContainer.y = pointer.y;
          },
          onDragEnd: (pointer) => {
            if (this.locked || window.AprincarInputGestures.isCancelled(pointer)) {
              restore();
              return;
            }

            const inSlot =
              Math.abs(tokenContainer.x - targetX) <= targetSize * 0.72 &&
              Math.abs(tokenContainer.y - targetY) <= targetSize * 0.72;

            if (inSlot) {
              this.updateState({ lastGesture: 'drag' });
              this.submitResult(tokenValue === this.challenge.answer, {
                selected: tokenValue,
                target: this.challenge.answer,
                interaction: 'drag'
              });
            } else {
              restore();
              this.updateState({ lastGesture: 'drag-cancel' });
            }
          },
          onTap: () => {
            if (this.locked) return;
            this.updateState({ lastGesture: 'tap' });
            this.submitResult(tokenValue === this.challenge.answer, {
              selected: tokenValue,
              target: this.challenge.answer,
              interaction: 'tap'
            });
          }
        }));
      });

      const state = {
        ...previous,
        mode: 'pattern',
        variant: 'train',
        familyId: 'logic',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        inputReady: false,
        patternGeometry: this.patternGeometry
      };
      window.__APRINCAR_GAME_STATE__ = state;
      this.positionPatternControls();
      if (restoreFocus.focused) {
        const match = this.patternControlTargets.find(({button}) => button.getAttribute('aria-label') === restoreFocus.selected);
        if (restoreFocus.selected === 'Criar meu padrão' && !this.patternSwitch.hidden) this.patternSwitch.focus();
        else (match || this.patternControlTargets[0])?.button.focus();
      }
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        if (window.__APRINCAR_GAME_STATE__ !== state || !this.scene.isActive()) return;
        this.patternRenderPending = false;
        if (!this.locked) this.updateState({ inputReady: true });
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(PatternPlayScene));
})();
