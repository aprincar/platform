(() => {
  const { C } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;
  const TRACE = window.AprincarTraceTools;
  // School cursive in one movement: loops turn left, and a repeated point is where the pen turns back.
  const PATHS = {
    l: [[[0.18,0.74],[0.367,0.62],[0.54,0.42],[0.626,0.24],[0.569,0.13],[0.454,0.2],[0.403,0.42],[0.418,0.64],[0.511,0.77],[0.641,0.76],[0.756,0.64]]],
    i: [[[0.22,0.66],[0.352,0.56],[0.444,0.42],[0.444,0.42],[0.431,0.6],[0.471,0.75],[0.59,0.77],[0.708,0.64]], [[0.464,0.27],[0.464,0.25]]],
    u: [[[0.14,0.66],[0.226,0.56],[0.284,0.42],[0.284,0.42],[0.277,0.6],[0.342,0.76],[0.457,0.74],[0.543,0.6],[0.572,0.42],[0.572,0.42],[0.565,0.6],[0.615,0.75],[0.702,0.76],[0.802,0.64]]],
    e: [[[0.16,0.68],[0.368,0.64],[0.56,0.55],[0.624,0.45],[0.512,0.38],[0.352,0.46],[0.32,0.62],[0.432,0.76],[0.624,0.77],[0.8,0.64]]],
    m: [[[0.08,0.68],[0.129,0.51],[0.211,0.45],[0.252,0.56],[0.252,0.77],[0.252,0.77],[0.277,0.58],[0.359,0.45],[0.433,0.47],[0.465,0.58],[0.465,0.77],[0.465,0.77],[0.49,0.58],[0.572,0.45],[0.646,0.47],[0.679,0.6],[0.703,0.74],[0.777,0.77],[0.9,0.64]]],
    li: [[[0.08,0.74],[0.215,0.62],[0.34,0.42],[0.402,0.24],[0.361,0.13],[0.278,0.2],[0.241,0.42],[0.252,0.64],[0.319,0.77],[0.413,0.76],[0.52,0.66],[0.62,0.56],[0.69,0.42],[0.69,0.42],[0.68,0.6],[0.71,0.75],[0.8,0.77],[0.89,0.64]], [[0.705,0.27],[0.705,0.25]]],
    le: [[[0.08,0.74],[0.215,0.62],[0.34,0.42],[0.402,0.24],[0.361,0.13],[0.278,0.2],[0.241,0.42],[0.252,0.64],[0.319,0.77],[0.413,0.76],[0.5,0.68],[0.63,0.64],[0.75,0.55],[0.79,0.45],[0.72,0.38],[0.62,0.46],[0.6,0.62],[0.67,0.76],[0.79,0.77],[0.9,0.64]]],
    mi: [[[0.05,0.68],[0.084,0.51],[0.14,0.45],[0.168,0.56],[0.168,0.77],[0.168,0.77],[0.184,0.58],[0.24,0.45],[0.291,0.47],[0.313,0.58],[0.313,0.77],[0.313,0.77],[0.33,0.58],[0.386,0.45],[0.436,0.47],[0.459,0.6],[0.476,0.74],[0.526,0.77],[0.61,0.66],[0.694,0.56],[0.753,0.42],[0.753,0.42],[0.744,0.6],[0.77,0.75],[0.845,0.77],[0.921,0.64]], [[0.765,0.27],[0.765,0.25]]]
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
      const paths = TRACE.smoothPaths(PATHS[key]);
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
        const near = score >= threshold;
        const matched = near && TRACE.followsPath(this.strokes, paths);
        await this.submitResult(matched, {
          assessment: near && !matched ? 'retry' : outcome,
          traceKey: key,
          coverage: Number(score.toFixed(3)),
          threshold,
          tolerance
        }, { retryMessage: near ? 'Siga a linha da bolinha até o fim.' : retryMessage });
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
