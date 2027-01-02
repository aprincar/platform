(() => {
  const { C } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;
  const TRACE = window.AprincarTraceTools;
  const PATHS = {
    I: [[[0.50, 0.18], [0.50, 0.82]]],
    L: [[[0.34, 0.18], [0.34, 0.80], [0.76, 0.80]]],
    T: [[[0.22, 0.20], [0.78, 0.20]], [[0.50, 0.20], [0.50, 0.82]]],
    V: [[[0.20, 0.20], [0.50, 0.82], [0.80, 0.20]]],
    A: [[[0.18, 0.82], [0.50, 0.18], [0.82, 0.82]], [[0.34, 0.58], [0.66, 0.58]]],
    E: [[[0.30, 0.18], [0.30, 0.82]], [[0.30, 0.20], [0.76, 0.20]], [[0.30, 0.50], [0.66, 0.50]], [[0.30, 0.80], [0.76, 0.80]]]
  };

  // Copies may be offset or smaller. Preserve discontinuities, retracing and
  // stroke order. Never enlarge a short mark into a letter.
  // `aspect` is how much wider than tall a board unit is. The model is square,
  // so a faithful copy on a wide board looks narrow in board units.
  function centerCopy(strokes, paths, aspect = 1) {
    let left = 1, right = 0, top = 1, bottom = 0;
    for (const stroke of strokes) for (const { x, y } of stroke) {
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (bottom - top < 0.32) return strokes;
    const model = paths.flat();
    const xs = model.map(([x]) => x), ys = model.map(([, y]) => y);
    const scale = (Math.max(...ys) - Math.min(...ys)) / (bottom - top);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return strokes.map(stroke => stroke.map(({ x, y }) => ({
      x: cx + (x - (left + right) / 2) * scale * aspect,
      y: cy + (y - (top + bottom) / 2) * scale
    })));
  }

  // With the proportions of the model, as wide as the board invites, or in between.
  // An I has no width to compare: read it at its widest, or a narrow T would pass.
  function copyReadings(strokes, paths, aspect) {
    const narrow = paths.flat().every(([x]) => Math.abs(x - paths[0][0][0]) < 0.05);
    return (narrow ? [Math.max(aspect, 1)] : [aspect, Math.sqrt(aspect), 1])
      .map(value => centerCopy(strokes, paths, value));
  }

  class PrintLettersScene extends window.AprincarBaseScene {
    configurePractice(session) {
      if (!this.gameHud || session?.copyPractice !== true) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'aprincar-writing-mode';
      button.addEventListener('click', () => {
        if (this.locked || this.roundPauseOpen || this.strokes.length || this.attempts) return;
        this.copyPractice = !this.copyPractice;
        this.nextRound();
      });
      this.gameHud.classList.add('has-copy');
      this.gameHud.append(button);
      this.modeButton = button;
    }

    updateState(values) {
      super.updateState(values);
      this.syncModeButton();
      const unavailable = this.locked || this.roundPauseOpen || this.traceActionIsDrawing?.();
      for (const button of this.traceActionButtons ?? []) {
        if (unavailable) button.setAttribute('aria-disabled', 'true');
        else button.removeAttribute('aria-disabled');
      }
    }

    configureTraceActions(actions) {
      TRACE.configureTraceActions(this, actions);
    }

    syncModeButton() {
      if (!this.modeButton) return;
      this.modeButton.disabled = Boolean(this.locked || this.roundPauseOpen || this.strokes.length || this.attempts);
      this.modeButton.textContent = this.copyPractice ? 'Com guia' : 'Copiar';
    }

    showModel(key) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('viewBox', '0 0 100 100');
      for (const stroke of PATHS[key]) {
        const line = document.createElementNS(svg.namespaceURI, 'polyline');
        line.setAttribute('points', stroke.map(([x, y]) => [x * 100, y * 100].join(',')).join(' '));
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke', 'currentColor');
        line.setAttribute('stroke-width', '8');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('stroke-linejoin', 'round');
        svg.append(line);
      }
      this.gameHud.querySelector('.aprincar-game-prompt').append(svg);
    }

    recordOutcome(result, metadata, options) {
      if (!this.challenge?.copy) return super.recordOutcome(result, metadata, options);
      return super.recordOutcome(result, { ...metadata, interaction: 'copy-model' },
        { ...options, skillId: 'writing.copy-letter', independent: false });
    }

    nextRound() {
      this.detachTraceInput?.();
      this.clearRound();
      this.strokes = [];
      this.levelText.setText(`Fase ${this.level}`);
      const entries = CFG.answers || Object.keys(PATHS);
      const key = entries[(this.level - 1) % entries.length];
      this.challenge = {
        answer: key,
        ...(this.copyPractice ? { copy: true } : {}),
        difficulty: Math.min(0.9, 0.28 + this.level * 0.08)
      };
      this.promptText.setText(this.copyPractice ? `Copie a letra ${key}` : `Trace a letra de forma ${key}`);
      if (this.copyPractice) this.showModel(key);
      this.syncModeButton();

      this.renderTraceRound();
    }

    onViewportResize() {
      TRACE.resizeTraceBoard(this);
    }

    renderTraceRound(previousState = { inputReady: true }) {
      const key = this.challenge.answer;
      const paths = PATHS[key];
      const layout = this.layout;
      const { drawingBounds, actions } = TRACE.writingLayout(layout);
      const background = this.add.graphics();
      background.fillStyle(0xffffff, 1);
      background.fillRoundedRect(
        drawingBounds.left,
        drawingBounds.top,
        drawingBounds.width,
        drawingBounds.height,
        18
      );
      background.lineStyle(3, 0xd9deea, 1);
      background.strokeRoundedRect(
        drawingBounds.left,
        drawingBounds.top,
        drawingBounds.width,
        drawingBounds.height,
        18
      );

      const guide = this.add.graphics();
      const guideAlpha = Math.max(0.13, 0.42 - (this.level - 1) * 0.035);
      const guidePixels = this.challenge.copy ? [] : TRACE.drawGuide(
        guide,
        paths,
        drawingBounds,
        C.purple,
        guideAlpha,
        layout.portrait ? 14 : 12
      );
      this.roundGroup.add([background, guide]);
      const caption = TRACE.drawStartCue(this, guidePixels, drawingBounds, 'início');

      const zone = this.add.rectangle(
        drawingBounds.left + drawingBounds.width / 2,
        drawingBounds.top + drawingBounds.height / 2,
        drawingBounds.width,
        drawingBounds.height,
        0xffffff,
        0.001
      ).setInteractive();

      const ink = this.add.graphics();
      this.roundGroup.add([zone, ink]);
      this.target(
        'print-letter-zone',
        drawingBounds.left + drawingBounds.width / 2,
        drawingBounds.top + drawingBounds.height / 2,
        drawingBounds.width,
        drawingBounds.height,
        'draw-zone'
      );

      this.traceActionGeometry = actions;
      const [clearAction, checkAction] = actions;
      const clear = this.addCardButton(clearAction.x, clearAction.y, clearAction.width, clearAction.height,
        'Limpar', '__clear__', C.white, 'action');
      const check = this.addCardButton(checkAction.x, checkAction.y, checkAction.width, checkAction.height,
        'Conferir', '__check__', C.sun, 'action');

      TRACE.bindTraceInput(this, { zone, ink, caption, drawingBounds, clear, check }, async () => {
        const tolerance = Math.max(0.085, 0.165 - (this.level - 1) * 0.01);
        const threshold = Math.min(0.86, 0.68 + (this.level - 1) * 0.025);
        const { copy } = this.challenge;
        const { score, matched, outcome, retryMessage } = TRACE.judgeTrace(this, paths, tolerance, threshold, {
          follows: TRACE.followsLines,
          hint: 'Siga só as linhas da letra.',
          ...(copy && {
            prepare: strokes => copyReadings(strokes, paths, drawingBounds.width / drawingBounds.height),
            message: 'Olhe o modelo e faça igual.'
          })
        });
        await this.submitResult(matched, {
          assessment: outcome,
          traceKey: key,
          coverage: Number(score.toFixed(3)),
          threshold,
          tolerance
        }, { retryMessage });
      });

      window.__APRINCAR_GAME_STATE__ = {
        ...previousState,
        mode: CFG.mode,
        variant: 'print',
        familyId: 'literacy',
        objective: CFG.objective,
        level: this.roundPauseOpen ? previousState.level : this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        drawingBounds,
        guidePoints: guidePixels,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        strokeCount: this.strokes.length,
        inputReady: !this.locked && previousState.inputReady
      };
      this.syncModeButton();
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(PrintLettersScene));
})();
