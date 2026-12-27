(() => {
  const { C } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;
  const TRACE = window.AprincarTraceTools;
  const PATHS = {
    'linha': [[[0.12, 0.50], [0.32, 0.50], [0.54, 0.50], [0.78, 0.50], [0.90, 0.50]]],
    'subida': [[[0.18, 0.78], [0.34, 0.62], [0.50, 0.46], [0.66, 0.30], [0.82, 0.16]]],
    'montanha': [[[0.10, 0.72], [0.28, 0.28], [0.46, 0.72], [0.64, 0.28], [0.86, 0.72]]],
    'onda': [[[0.08, 0.54], [0.20, 0.32], [0.34, 0.54], [0.48, 0.76], [0.62, 0.54], [0.76, 0.32], [0.90, 0.54]]],
    'curva': [[[0.18, 0.24], [0.12, 0.42], [0.18, 0.66], [0.38, 0.78], [0.62, 0.72], [0.82, 0.52], [0.84, 0.28]]],
    'espiral': [[[0.18, 0.52], [0.28, 0.30], [0.54, 0.20], [0.78, 0.34], [0.82, 0.58], [0.64, 0.76], [0.40, 0.72], [0.30, 0.54], [0.42, 0.40], [0.58, 0.42], [0.62, 0.54]]]
  };

  class PrewritingTrailsScene extends window.AprincarBaseScene {
    nextRound() {
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);
      const entries = Object.keys(PATHS);
      const key = entries[(this.level - 1) % entries.length];
      const paths = PATHS[key];
      const layout = this.layout;
      const { drawingBounds, actions } = TRACE.writingLayout(layout);
      this.challenge = {
        answer: key,
        difficulty: Math.min(0.9, 0.28 + this.level * 0.08)
      };
      this.promptText.setText(`Siga o caminho: ${key.replaceAll('-', ' ')}`);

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
      // Paint the opaque background and guide first, so the nonverbal start cue is visible.
      this.roundGroup.add([background, guide]);
      const start = guidePixels[0]?.[0];
      if (start) {
        const marker = this.add.circle(start.x, start.y, 10, C.leaf, 0.95);
        const markerText = this.add.text(start.x + 16, start.y - 11, 'comece', {
          fontFamily: window.AprincarConstants.FONT,
          fontSize: layout.portrait ? '12px' : '13px',
          fontStyle: 'bold',
          color: '#166534'
        });
        this.roundGroup.add([marker, markerText]);
      }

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
        'prewriting-zone',
        drawingBounds.left + drawingBounds.width / 2,
        drawingBounds.top + drawingBounds.height / 2,
        drawingBounds.width,
        drawingBounds.height,
        'draw-zone'
      );

      this.strokes = [];
      let current = null;
      let previous = null;

      zone.on('pointerdown', (pointer) => {
        if (this.locked) return;
        current = [];
        previous = { x: pointer.x, y: pointer.y };
        this.strokes.push(current);
        TRACE.appendPoint(current, TRACE.normalizePoint(pointer, drawingBounds));
        this.updateState({ strokeCount: this.strokes.length, lastGesture: 'draw' });
      });

      zone.on('pointermove', (pointer) => {
        if (this.locked || !pointer.isDown || !current || !previous) return;
        TRACE.appendPoint(current, TRACE.normalizePoint(pointer, drawingBounds));
        ink.lineStyle(layout.portrait ? 10 : 9, C.blue, 0.92);
        ink.lineBetween(previous.x, previous.y, pointer.x, pointer.y);
        previous = { x: pointer.x, y: pointer.y };
      });

      this.input.on('pointerup', () => {
        if (!this.locked && current?.length >= 2) {
          this.statusText.setText('Traço registrado. Toque em Conferir.');
          this.gameFeedback?.removeAttribute('data-result');
        }
        current = null;
        previous = null;
        this.updateState({ strokeCount: this.strokes.length, inputReady: !this.locked });
      });

      const [clearAction, checkAction] = actions;
      const clear = this.addCardButton(clearAction.x, clearAction.y, clearAction.width, clearAction.height,
        'Limpar', '__clear__', C.white, 'action');
      const check = this.addCardButton(checkAction.x, checkAction.y, checkAction.width, checkAction.height,
        'Conferir', '__check__', C.sun, 'action');

      clear.removeAllListeners('pointerup');
      clear.on('pointerup', () => {
        if (this.locked) return;
        ink.clear();
        this.strokes = [];
        current = null; previous = null;
        this.statusText.setText('');
        this.gameFeedback?.removeAttribute('data-result');
        this.updateState({ strokeCount: 0, lastGesture: 'clear' });
      });

      check.removeAllListeners('pointerup');
      check.on('pointerup', async () => {
        if (this.locked) return;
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
        mode: CFG.mode,
        variant: 'trails',
        familyId: 'literacy',
        objective: CFG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        drawingBounds,
        guidePoints: guidePixels,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        strokeCount: 0,
        inputReady: true
      };
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(PrewritingTrailsScene));
})();
