(() => {
  const { C } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;
  const TRACE = window.AprincarTraceTools;
  const PATHS = {
    'linha': [[[0.12, 0.50], [0.32, 0.50], [0.54, 0.50], [0.78, 0.50], [0.90, 0.50]]],
    'subida': [[[0.18, 0.78], [0.34, 0.62], [0.50, 0.46], [0.66, 0.30], [0.82, 0.16]]],
    // A repeated point is a corner.
    'montanha': [[[0.10, 0.72], [0.28, 0.28], [0.28, 0.28], [0.46, 0.72], [0.46, 0.72], [0.64, 0.28], [0.64, 0.28], [0.86, 0.72]]],
    'onda': [[[0.080, 0.540], [0.150, 0.384], [0.220, 0.320], [0.290, 0.384], [0.360, 0.540], [0.430, 0.696], [0.500, 0.760], [0.570, 0.696], [0.640, 0.540], [0.710, 0.384], [0.780, 0.320], [0.850, 0.384], [0.920, 0.540]]],
    'curva': [[[0.160, 0.300], [0.186, 0.476], [0.260, 0.625], [0.370, 0.725], [0.500, 0.760], [0.630, 0.725], [0.740, 0.625], [0.814, 0.476], [0.840, 0.300]]],
    'espiral': [[[0.090, 0.500], [0.267, 0.232], [0.592, 0.197], [0.804, 0.389], [0.762, 0.633], [0.536, 0.740], [0.324, 0.655], [0.280, 0.475], [0.403, 0.352], [0.564, 0.364], [0.636, 0.468], [0.590, 0.561], [0.500, 0.576]]]
  };

  class PrewritingTrailsScene extends window.AprincarBaseScene {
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
      const skillId = ['onda', 'curva', 'espiral'].includes(this.challenge.answer)
        ? 'motor.prewriting.curves'
        : CFG.skillId;
      return super.recordOutcome(result, metadata, { ...options, skillId });
    }

    nextRound() {
      if (this.mobileFirst && window.innerWidth > 0 && window.innerHeight > 0) {
        this.scale.resize(window.innerWidth, window.innerHeight);
        this.layoutChrome();
      }
      this.detachTraceInput?.();
      this.clearRound();
      this.strokes = [];
      this.levelText.setText(`Fase ${this.level}`);
      const entries = Object.keys(PATHS);
      const key = entries[(this.level - 1) % entries.length];
      this.challenge = {
        answer: key,
        difficulty: Math.min(0.9, 0.28 + this.level * 0.08)
      };
      this.promptText.setText(`Siga o caminho: ${key.replaceAll('-', ' ')}`);

      this.renderTraceRound();
    }

    onViewportResize() {
      TRACE.resizeTraceBoard(this);
    }

    renderTraceRound(previousState = { inputReady: true }) {
      const key = this.challenge.answer;
      const paths = TRACE.smoothPaths(PATHS[key]);
      const layout = this.layout;
      const { drawingBounds, actions } = TRACE.writingLayout(layout, false, true);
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
      const caption = TRACE.drawStartCue(this, guidePixels, drawingBounds, 'comece');

      this.target(
        'prewriting-zone',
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
        const { score, matched, retryMessage, outcome } = TRACE.judgeTrace(this, paths, tolerance, threshold, {
          follows: TRACE.followsTrail,
          hint: 'Siga a linha da bolinha até o fim.'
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
        variant: 'trails',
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

  new Phaser.Game(window.createAprincarPhaserConfig(PrewritingTrailsScene));
})();
