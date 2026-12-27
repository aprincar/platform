(() => {
  const { C } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;
  const TRACE = window.AprincarTraceTools;
  const PATHS = {
    l: [[[0.30,0.76],[0.34,0.54],[0.38,0.28],[0.48,0.14],[0.58,0.24],[0.56,0.46],[0.48,0.68],[0.56,0.78],[0.72,0.70]]],
    i: [[[0.28,0.62],[0.34,0.46],[0.38,0.72],[0.48,0.78],[0.62,0.68]], [[0.36,0.30],[0.36,0.28]]],
    u: [[[0.22,0.48],[0.24,0.70],[0.34,0.78],[0.46,0.72],[0.52,0.50],[0.52,0.72],[0.62,0.78],[0.76,0.66]]],
    e: [[[0.20,0.62],[0.36,0.54],[0.56,0.54],[0.48,0.42],[0.30,0.44],[0.26,0.62],[0.38,0.76],[0.58,0.76],[0.76,0.64]]],
    m: [[[0.14,0.70],[0.22,0.48],[0.30,0.72],[0.38,0.48],[0.46,0.72],[0.54,0.48],[0.64,0.72],[0.80,0.64]]],
    li: [[[0.14,0.76],[0.18,0.48],[0.24,0.18],[0.34,0.14],[0.40,0.28],[0.34,0.56],[0.30,0.72],[0.42,0.78],[0.54,0.68],[0.58,0.50],[0.60,0.72],[0.72,0.78],[0.84,0.66]], [[0.58,0.34],[0.58,0.32]]],
    le: [[[0.12,0.76],[0.18,0.42],[0.24,0.18],[0.34,0.14],[0.40,0.30],[0.34,0.58],[0.30,0.72],[0.42,0.78],[0.52,0.66],[0.62,0.56],[0.76,0.56],[0.68,0.44],[0.54,0.46],[0.50,0.62],[0.62,0.76],[0.82,0.66]]],
    mi: [[[0.10,0.70],[0.18,0.48],[0.26,0.72],[0.34,0.48],[0.42,0.72],[0.50,0.48],[0.58,0.72],[0.68,0.66],[0.72,0.50],[0.74,0.72],[0.84,0.78],[0.90,0.68]], [[0.72,0.34],[0.72,0.32]]]
  };

  class CursiveLettersScene extends window.AprincarBaseScene {
    updateState(values) {
      super.updateState(values);
      const unavailable = this.locked || this.roundPauseOpen || this.traceActionIsDrawing?.();
      for (const button of this.traceActionButtons ?? []) {
        if (unavailable) button.setAttribute('aria-disabled', 'true');
        else button.removeAttribute('aria-disabled');
      }
    }

    configureTraceActions(actions) {
      TRACE.configureTraceActions(this, actions);
    }

    // Include inconclusive checks, which bypass recordEvidence.
    recordOutcome(result, metadata, options) {
      const skillId = ['li', 'le', 'mi'].includes(this.challenge.answer)
        ? 'writing.cursive.join'
        : CFG.skillId;
      return super.recordOutcome(result, metadata, { ...options, skillId });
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
        difficulty: Math.min(0.9, 0.28 + this.level * 0.08)
      };
      this.promptText.setText(`Acompanhe o movimento da cursiva: ${key}`);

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
      const guidePixels = TRACE.drawGuide(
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
        'cursive-zone',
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
        const { score, retryMessage, outcome } = TRACE.assessTrace(this.strokes, paths, tolerance, threshold);
        await this.submitResult(score >= threshold, {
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
        variant: 'cursive',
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
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(CursiveLettersScene));
})();
