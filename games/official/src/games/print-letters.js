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

  class PrintLettersScene extends window.AprincarBaseScene {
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
      this.promptText.setText(`Trace a letra de forma ${key}`);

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
        'print-letter-zone',
        drawingBounds.left + drawingBounds.width / 2,
        drawingBounds.top + drawingBounds.height / 2,
        drawingBounds.width,
        drawingBounds.height,
        'draw-zone'
      );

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
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(PrintLettersScene));
})();
