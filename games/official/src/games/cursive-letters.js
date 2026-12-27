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
    async create() {
      const syncViewport = () => {
        if (!this.mobileFirst || window.innerWidth <= 0 || window.innerHeight <= 0) return;
        this.scale.resize(window.innerWidth, window.innerHeight);
        // The Phaser scene is paused while the modal is open; keep its board
        // and retained ink in sync without changing dialog focus or progress.
        if (this.roundPauseOpen) {
          this.layoutChrome();
          this.onViewportResize();
        }
      };
      window.addEventListener('resize', syncViewport);
      const observer = new ResizeObserver(syncViewport);
      observer.observe(document.documentElement);
      this.events.once('shutdown', () => {
        window.removeEventListener('resize', syncViewport);
        observer.disconnect();
      });
      await super.create();
    }

    nextRound() {
      if (this.mobileFirst && window.innerWidth > 0 && window.innerHeight > 0) {
        this.scale.resize(window.innerWidth, window.innerHeight);
        this.layoutChrome();
      }
      if (this.cursivePointerUp) this.detachCursiveListeners();
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);
      const entries = CFG.answers || Object.keys(PATHS);
      const key = entries[(this.level - 1) % entries.length];
      this.challenge = { answer: key, difficulty: Math.min(0.9, 0.28 + this.level * 0.08) };
      this.strokes = [];
      this.activeStroke = null;
      this.strokePointerId = null;
      this.renderRound();
      this.observeCursiveViewport();
    }

    observeCursiveViewport() {
      if (this.cursiveViewportObserver) return;
      const parent = this.game.canvas.parentElement;
      if (!parent) return;
      this.cursiveViewportObserver = new ResizeObserver(() => {
        const { width, height } = parent.getBoundingClientRect();
        if (width <= 0 || height <= 0 ||
            (Math.abs(width - this.scale.width) < 1 && Math.abs(height - this.scale.height) < 1)) return;
        this.scale.getParentBounds();
        this.scale.refresh();
      });
      this.cursiveViewportObserver.observe(parent);
      this.events.once('shutdown', () => {
        this.cursiveViewportObserver?.disconnect();
        this.cursiveViewportObserver = null;
      });
    }

    onViewportResize() {
      if (!this.challenge || !this.roundGroup) return;
      const previous = window.__APRINCAR_GAME_STATE__;
      if (previous?.viewport?.width === this.layout.width && previous?.viewport?.height === this.layout.height) return;
      if (this.activeStroke) {
        this.strokes = this.strokes.filter(stroke => stroke !== this.activeStroke);
        this.activeStroke = null;
        this.strokePointerId = null;
        this.input.resetPointers();
        this.statusText.setText('Continue o desenho.');
      }
      this.detachCursiveListeners();
      this.roundGroup.destroy(true);
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.renderRound(previous);
    }

    renderRound(previousState = {}) {
      const key = this.challenge.answer;
      const paths = PATHS[key];
      const layout = this.layout;
      const { drawingBounds, actions } = TRACE.writingLayout(layout, false, true);
      this.promptText.setText(`Acompanhe o movimento da cursiva: ${key}`);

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
      const start = guidePixels[0]?.[0];
      if (start) {
        const marker = this.add.circle(start.x, start.y, 10, C.leaf, 0.95);
        const markerText = this.add.text(start.x + 16, Math.max(drawingBounds.top + 2, start.y - 24), 'início', {
          fontFamily: window.AprincarConstants.FONT,
          fontSize: layout.portrait ? '12px' : '13px',
          fontStyle: 'bold',
          color: '#166534',
          backgroundColor: '#ffffff',
          padding: { left: 3, right: 3 }
        });
        this.roundGroup.add([marker, markerText]);
      }

      this.target(
        'cursive-zone',
        drawingBounds.left + drawingBounds.width / 2,
        drawingBounds.top + drawingBounds.height / 2,
        drawingBounds.width,
        drawingBounds.height,
        'draw-zone'
      );

      let current = null;
      let previous = null;
      let pointerId = null;
      let actionPointer = null;
      const redrawInk = () => {
        ink.clear();
        ink.lineStyle(layout.portrait ? 10 : 9, C.blue, 0.92);
        for (const stroke of this.strokes) {
          for (let index = 1; index < stroke.length; index += 1) {
            const a = stroke[index - 1], b = stroke[index];
            ink.lineBetween(
              drawingBounds.left + a.x * drawingBounds.width,
              drawingBounds.top + a.y * drawingBounds.height,
              drawingBounds.left + b.x * drawingBounds.width,
              drawingBounds.top + b.y * drawingBounds.height
            );
          }
        }
      };

      redrawInk();
      zone.on('pointerdown', (pointer) => {
        if (this.locked || this.activeStroke) return;
        pointerId = pointer.id;
        this.strokePointerId = pointer.id;
        current = [];
        this.activeStroke = current;
        previous = { x: pointer.x, y: pointer.y };
        this.strokes.push(current);
        TRACE.appendPoint(current, TRACE.normalizePoint(pointer, drawingBounds));
        this.updateState({ strokeCount: this.strokes.length, lastGesture: 'draw' });
      });

      zone.on('pointermove', (pointer) => {
        if (this.locked || !pointer.isDown || pointer.id !== pointerId || this.activeStroke !== current || !current || !previous) return;
        TRACE.appendPoint(current, TRACE.normalizePoint(pointer, drawingBounds));
        ink.lineStyle(layout.portrait ? 10 : 9, C.blue, 0.92);
        ink.lineBetween(previous.x, previous.y, pointer.x, pointer.y);
        previous = { x: pointer.x, y: pointer.y };
      });

      const finishStroke = (pointer, outside) => {
        if (actionPointer?.id === pointer.id) actionPointer = null;
        if (!current || pointer.id !== pointerId) return;
        const cancelled = outside || pointer.wasCanceled || pointer.x < 0 || pointer.y < 0 ||
          pointer.x > layout.width || pointer.y > layout.height;
        if (cancelled) {
          this.strokes = this.strokes.filter(stroke => stroke !== current);
          redrawInk();
          this.statusText.setText('Continue o desenho.');
        } else if (!this.locked && current.length >= 2) {
          this.statusText.setText('Traço registrado. Toque em Conferir.');
          this.gameFeedback?.removeAttribute('data-result');
        }
        current = null;
        previous = null;
        pointerId = null;
        this.activeStroke = null;
        this.strokePointerId = null;
        this.updateState({ strokeCount: this.strokes.length, inputReady: !this.locked });
      };
      this.cursivePointerUp = pointer => finishStroke(pointer, false);
      this.cursivePointerUpOutside = pointer => finishStroke(pointer, true);
      this.input.on('pointerup', this.cursivePointerUp);
      this.input.on('pointerupoutside', this.cursivePointerUpOutside);
      if (!this.cursiveCleanupRegistered) {
        this.cursiveCleanupRegistered = true;
        this.events.once('shutdown', () => {
          this.detachCursiveListeners();
          this.cursiveCleanupRegistered = false;
        });
      }

      const [clearAction, checkAction] = actions;
      const clear = this.addCardButton(clearAction.x, clearAction.y, clearAction.width, clearAction.height,
        'Limpar', '__clear__', C.white, 'action');
      const check = this.addCardButton(checkAction.x, checkAction.y, checkAction.width, checkAction.height,
        'Conferir', '__check__', C.sun, 'action');

      const armAction = (pointer, button) => {
        if (!this.locked && !current && !actionPointer) actionPointer = { id: pointer.id, button };
      };
      const releaseAction = (pointer, button) => {
        if (actionPointer?.id !== pointer.id || actionPointer.button !== button) return false;
        actionPointer = null;
        return !pointer.wasCanceled && !this.locked && !current;
      };
      clear.removeAllListeners('pointerup');
      clear.on('pointerdown', pointer => armAction(pointer, clear));
      clear.on('pointerup', pointer => {
        if (!releaseAction(pointer, clear)) return;
        ink.clear();
        this.strokes = [];
        current = null; previous = null; pointerId = null; this.activeStroke = null; this.strokePointerId = null;
        this.statusText.setText('');
        this.gameFeedback?.removeAttribute('data-result');
        this.updateState({ strokeCount: 0, lastGesture: 'clear' });
      });

      check.removeAllListeners('pointerup');
      check.on('pointerdown', pointer => armAction(pointer, check));
      check.on('pointerup', async pointer => {
        if (!releaseAction(pointer, check)) return;
        const tolerance = Math.max(0.085, 0.165 - (this.level - 1) * 0.01);
        const threshold = Math.min(0.86, 0.68 + (this.level - 1) * 0.025);
        const { score, retryMessage } = TRACE.assessTrace(this.strokes, paths, tolerance, threshold);
        await this.submitResult(score >= threshold, {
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
        strokeCount: this.strokes.length,
        inputReady: !this.locked
      };
    }

    detachCursiveListeners() {
      this.input.off('pointerup', this.cursivePointerUp);
      this.input.off('pointerupoutside', this.cursivePointerUpOutside);
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(CursiveLettersScene));
})();
