// Ateliê de Letras — Escola de Escrita
(() => {
  const { C, FONT } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;

  class HandwritingScene extends window.AprincarBaseScene {
    nextRound() {
      if (this.writingPointerUp) this.detachWritingListeners();
      this.clearRound();
      this.pendingEvaluation = false;
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateLetterChallenge({ rng, seed, level: this.level });

      if (Array.isArray(CFG.answers) && CFG.answers.length) {
        this.challenge.answer = CFG.answers[(this.level - 1) % CFG.answers.length];
      } else if (CFG.answer) {
        this.challenge.answer = CFG.answer;
      }

      this.strokes = [];
      this.activeStroke = null;
      this.strokePointerId = null;
      this.renderRound();
      this.observeWritingViewport();
    }

    observeWritingViewport() {
      if (this.writingViewportObserver) return;
      const canvas = this.game.canvas;
      const parent = canvas.parentElement;
      if (!parent) return;
      // The sandbox cannot listen for mouseup in the parent window. Capture
      // the mouse so Phaser receives the release and checks its coordinates
      // even when it happens beyond the iframe. Touch keeps its native owner.
      const captureMouse = event => {
        if (event.pointerType === 'mouse' && event.button === 0) canvas.setPointerCapture?.(event.pointerId);
      };
      const cancelMouse = event => {
        const mouse = this.input.mousePointer;
        if (event.pointerType === 'mouse' && mouse) this.writingPointerUpOutside(mouse);
      };
      canvas.addEventListener('pointerdown', captureMouse);
      canvas.addEventListener('pointercancel', cancelMouse);
      this.writingViewportObserver = new ResizeObserver(() => {
        const { width, height } = parent.getBoundingClientRect();
        if (width <= 0 || height <= 0 ||
            (Math.abs(width - this.scale.width) < 1 && Math.abs(height - this.scale.height) < 1)) return;
        this.scale.getParentBounds();
        this.scale.refresh();
      });
      this.writingViewportObserver.observe(parent);
      const cleanup = () => {
        canvas.removeEventListener('pointerdown', captureMouse);
        canvas.removeEventListener('pointercancel', cancelMouse);
        this.detachWritingListeners();
        this.writingViewportObserver?.disconnect();
        this.writingViewportObserver = null;
      };
      this.events.once('shutdown', cleanup);
      this.events.once('destroy', cleanup);
    }

    onViewportResize() {
      if (!this.challenge || !this.roundGroup) return;
      const previous = window.__APRINCAR_GAME_STATE__;
      if (previous?.viewport?.width === this.layout.width &&
          previous?.viewport?.height === this.layout.height) return;
      // Normalized completed ink survives reflow. The interrupted gesture
      // cannot continue with coordinates from the old drawing surface.
      if (this.activeStroke) {
        this.strokes = this.strokes.filter(stroke => stroke !== this.activeStroke);
        this.activeStroke = null;
        this.strokePointerId = null;
        this.input.resetPointers();
        this.statusText.setText('Continue o desenho.');
      }
      this.detachWritingListeners();
      this.roundGroup.destroy(true);
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.renderRound(previous);
    }

    detachWritingListeners() {
      this.input.off('pointerup', this.writingPointerUp);
      this.input.off('pointerupoutside', this.writingPointerUpOutside);
    }

    renderRound(previousState = {}) {
      const layout = this.layout;
      const guideAlpha = Math.max(0.12, 0.45 - (this.level - 1) * 0.06);
      this.promptText.setText(`Desenhe a letra ${this.challenge.answer}`);
      const { drawingBounds, referenceBounds, actions } = window.AprincarTraceTools.writingLayout(layout, true);

      const refGfx = this.add.graphics();
      refGfx.fillStyle(0xf1f5f9, 1);
      refGfx.fillRoundedRect(
        referenceBounds.left,
        referenceBounds.top,
        referenceBounds.width,
        referenceBounds.height,
        18
      );
      refGfx.lineStyle(2, 0xcbd5e1, 1);
      refGfx.strokeRoundedRect(
        referenceBounds.left,
        referenceBounds.top,
        referenceBounds.width,
        referenceBounds.height,
        18
      );

      const referenceFontSize = window.AprincarLayout.clamp(
        Math.min(referenceBounds.width, referenceBounds.height) * 0.68,
        28,
        layout.portrait ? 88 : 150
      );
      const letterRef = this.add.text(
        referenceBounds.left + referenceBounds.width / 2,
        referenceBounds.top + referenceBounds.height / 2,
        this.challenge.answer,
        {
          fontFamily: FONT,
          fontSize: `${Math.round(referenceFontSize)}px`,
          fontStyle: 'bold',
          color: '#8b5cf6'
        }
      ).setOrigin(0.5);

      const zoneGfx = this.add.graphics();
      zoneGfx.fillStyle(0xffffff, 1);
      zoneGfx.fillRoundedRect(
        drawingBounds.left,
        drawingBounds.top,
        drawingBounds.width,
        drawingBounds.height,
        18
      );
      zoneGfx.lineStyle(3, 0x8b5cf6, 0.35);
      zoneGfx.strokeRoundedRect(
        drawingBounds.left,
        drawingBounds.top,
        drawingBounds.width,
        drawingBounds.height,
        18
      );

      const guideFontSize = window.AprincarLayout.clamp(
        Math.min(drawingBounds.width, drawingBounds.height) * 0.62,
        48,
        layout.portrait ? 220 : 250
      );
      const zoneCenterX = drawingBounds.left + drawingBounds.width / 2;
      const zoneCenterY = drawingBounds.top + drawingBounds.height / 2;

      const guideGhost = this.add.text(
        zoneCenterX,
        zoneCenterY,
        this.challenge.answer,
        {
          fontFamily: FONT,
          fontSize: `${Math.round(guideFontSize)}px`,
          fontStyle: 'bold',
          color: '#8b5cf6'
        }
      ).setOrigin(0.5).setAlpha(guideAlpha);

      const zone = this.add.rectangle(
        zoneCenterX,
        zoneCenterY,
        drawingBounds.width,
        drawingBounds.height,
        0xffffff,
        0.001
      ).setInteractive();

      this.handwritingGraphics = this.add.graphics();

      this.roundGroup.add([
        refGfx,
        letterRef,
        zoneGfx,
        guideGhost,
        zone,
        this.handwritingGraphics
      ]);

      this.target(
        'handwriting-zone',
        zoneCenterX,
        zoneCenterY,
        drawingBounds.width,
        drawingBounds.height,
        'draw-zone'
      );

      const redrawInk = () => {
        this.handwritingGraphics.clear();
        this.handwritingGraphics.lineStyle(layout.portrait ? 10 : 12, C.blue, 0.9);
        // Reproject prior ink onto the current normalized bounds.
        for (const stroke of this.strokes) {
          for (let i = 1; i < stroke.length; i++) {
            const a = stroke[i - 1], b = stroke[i];
            this.handwritingGraphics.lineBetween(
              drawingBounds.left + a.x * drawingBounds.width,
              drawingBounds.top + a.y * drawingBounds.height,
              drawingBounds.left + b.x * drawingBounds.width,
              drawingBounds.top + b.y * drawingBounds.height
            );
          }
        }
      };
      redrawInk();
      let actionPointer = null;
      let current = null;
      let previous = null;

      zone.on('pointerdown', (pointer) => {
        if (this.locked || this.pendingEvaluation || this.activeStroke) return;
        current = [];
        this.activeStroke = current;
        this.strokePointerId = pointer.id;
        previous = { x: pointer.x, y: pointer.y };
        this.strokes.push(current);
        current.push(this.normPoint(pointer, zone));
        this.updateState({ strokeCount: this.strokes.length, lastGesture: 'draw' });
        if (window.AprincarAudio) window.AprincarAudio.click();
      });

      zone.on('pointermove', (pointer) => {
        if (
          this.locked ||
          this.pendingEvaluation ||
          !pointer.isDown ||
          pointer.id !== this.strokePointerId ||
          !current || this.activeStroke !== current ||
          !previous
        ) {
          return;
        }

        const point = this.normPoint(pointer, zone);
        window.AprincarTraceTools.appendPoint(current, point);
        this.handwritingGraphics.lineBetween(
          previous.x,
          previous.y,
          pointer.x,
          pointer.y
        );
        previous = { x: pointer.x, y: pointer.y };
      });

      const finishStroke = (pointer, outside) => {
        if (actionPointer?.id === pointer.id) actionPointer = null;
        if (pointer.id !== this.strokePointerId) return;
        // Phaser delivers native touchcancel through the release path and
        // exposes wasCanceled. A physical touch can also retain its original
        // canvas target while its coordinates have left the canvas.
        const cancelled = outside || pointer.wasCanceled ||
          pointer.x < 0 || pointer.y < 0 || pointer.x > layout.width || pointer.y > layout.height;
        if (cancelled) {
          this.strokes = this.strokes.filter(stroke => stroke !== current);
          redrawInk();
          this.statusText.setText('Continue o desenho.');
        } else if (!this.locked && !this.pendingEvaluation && current?.length >= 2) {
          this.statusText.setText('Traço registrado. Toque em Conferir.');
          this.gameFeedback?.removeAttribute('data-result');
        }
        this.activeStroke = null;
        this.strokePointerId = null;
        current = null;
        previous = null;
        this.updateState({ strokeCount: this.strokes.length, inputReady: !this.locked && !this.pendingEvaluation });
      };
      this.writingPointerUp = pointer => finishStroke(pointer, false);
      this.writingPointerUpOutside = pointer => finishStroke(pointer, true);
      this.input.on('pointerup', this.writingPointerUp);
      this.input.on('pointerupoutside', this.writingPointerUpOutside);

      const [clearAction, checkAction] = actions;
      const clear = this.addCardButton(clearAction.x, clearAction.y, clearAction.width, clearAction.height,
        'Limpar', '__clear__', C.white, 'action');
      const check = this.addCardButton(checkAction.x, checkAction.y, checkAction.width, checkAction.height,
        'Conferir', '__check__', C.sun, 'action');
      const armAction = (pointer, button) => {
        if (!this.locked && !this.pendingEvaluation && !this.activeStroke && !actionPointer) {
          actionPointer = { id: pointer.id, button };
        }
      };
      const releaseAction = (pointer, button) => {
        if (actionPointer?.id !== pointer.id || actionPointer.button !== button) return false;
        actionPointer = null;
        return !pointer.wasCanceled && !this.locked && !this.pendingEvaluation && !this.activeStroke;
      };
      clear.removeAllListeners('pointerup');
      clear.on('pointerdown', pointer => armAction(pointer, clear));
      clear.on('pointerup', pointer => {
        if (!releaseAction(pointer, clear)) return;
        this.strokes = [];
        redrawInk();
        this.activeStroke = null;
        this.strokePointerId = null;
        current = null; previous = null;
        this.statusText.setText('');
        this.gameFeedback?.removeAttribute('data-result');
        this.updateState({ strokeCount: 0, lastGesture: 'clear' });
      });

      check.removeAllListeners('pointerup');
      check.on('pointerdown', pointer => armAction(pointer, check));
      check.on('pointerup', async pointer => {
        if (!releaseAction(pointer, check)) return;

        this.pendingEvaluation = true;
        this.updateState({ inputReady: false });
        try {
          const reply = await aprincar.capability.request('handwriting.evaluate', {
            symbol: this.challenge.answer,
            strokes: this.strokes,
            includeAssessment: true
          });
          // Earlier hosts return just the summary and use an all-zero
          // result for insufficient input. Never persist the response envelope.
          const result = reply?.result ?? reply;
          if (typeof result?.recognized !== 'boolean') throw new Error('Handwriting assessment missing');
          const assessment = reply?.outcome ??
            (result.recognized ? 'matched' : result.confidence === 0 ? 'inconclusive' : 'retry');
          if (!['matched', 'retry', 'inconclusive'].includes(assessment) ||
              (assessment === 'matched') !== result.recognized) throw new Error('Invalid handwriting assessment');
          this.pendingEvaluation = false;
          await this.submitResult(result.recognized, {
            assessment,
            handwriting: result,
            symbol: this.challenge.answer,
            guideAlpha
          });
        } catch (error) {
          this.pendingEvaluation = false;
          if (this.locked) {
            // submitResult may have written evidence before the acknowledgement failed.
            // Keep the round locked: retrying must not duplicate a learning record.
            this.updateState({ inputReady: false, lastResult: 'error' });
            this.gameFeedback?.removeAttribute('data-result');
            this.statusText.setText('Registro não confirmado. Saia e tente de novo.');
            console.warn('Aprincar handwriting evidence could not be confirmed', error);
            return;
          }
          this.updateState({ inputReady: true });
          this.statusText.setText('Não foi possível conferir. Tente novamente.');
          console.warn('Aprincar handwriting evaluation unavailable', error);
        }
      });

      window.__APRINCAR_GAME_STATE__ = {
        ...previousState,
        mode: 'handwriting',
        variant: 'letters',
        familyId: 'literacy',
        objective: CFG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        drawingBounds,
        referenceBounds,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        strokeCount: this.strokes.length,
        attempts: this.attempts,
        inputReady: !this.locked && !this.pendingEvaluation
      };
    }

    normPoint(pointer, zone) {
      const bounds = zone.getBounds();
      return {
        x: (pointer.x - bounds.left) / bounds.width,
        y: (pointer.y - bounds.top) / bounds.height,
        t: Date.now()
      };
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(HandwritingScene));
})();
