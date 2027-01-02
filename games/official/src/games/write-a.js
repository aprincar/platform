// Ateliê de Letras — Escola de Escrita
(() => {
  const { C, FONT } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;
  // Describe the model, without inferring a specific error from a shape score.
  const reminders = {
    A: 'Veja os lados e a barra do A.',
    B: 'Veja a linha e as duas curvas do B.',
    V: 'Veja os lados e a ponta do V.',
    R: 'Veja a curva e a perna do R.',
    T: 'Veja a barra de cima do T.'
  };

  class HandwritingScene extends window.AprincarBaseScene {
    configureExploration() {
      if (!this.gameHud || this.modeButton?.isConnected) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'aprincar-writing-mode';
      button.addEventListener('click', () => {
        if (this.locked || this.roundPauseOpen || this.pendingEvaluation || this.activeStroke) return;
        window.AprincarInstructions.stop();
        // Both sheets live only in this scene. Swapping never starts another
        // round or clears the guided retry, its feedback or its ink.
        const next = this.otherSheet;
        this.otherSheet = {
          strokes: this.strokes,
          state: window.__APRINCAR_GAME_STATE__,
          feedback: this.gameFeedback.textContent,
          result: this.gameFeedback.dataset.result
        };
        this.strokes = next.strokes;
        this.exploring = !this.exploring;
        this.statusText.setText(next.feedback);
        if (next.result) this.gameFeedback.dataset.result = next.result;
        else this.gameFeedback.removeAttribute('data-result');
        this.rebuildBoard(next.state);
      });
      this.gameHud.classList.add('has-copy');
      this.gameHud.append(button);
      this.modeButton = button;
      this.exploring = false;
      this.otherSheet = { strokes: [], feedback: '' };
    }

    updateState(values) {
      super.updateState(values);
      const unavailable = Boolean(this.locked || this.roundPauseOpen || this.pendingEvaluation || this.activeStroke);
      for (const { button } of this.writingActionTargets ?? []) {
        if (unavailable) button.setAttribute('aria-disabled', 'true');
        else button.removeAttribute('aria-disabled');
      }
      if (this.modeButton) {
        this.modeButton.disabled = unavailable;
      }
    }

    positionWritingActions() {
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, width, height } of this.writingActionTargets ?? []) {
        Object.assign(button.style, {
          left: `${rect.left + (x - width / 2) * sx}px`,
          top: `${rect.top + (y - height / 2) * sy}px`,
          width: `${width * sx}px`, height: `${height * sy}px`
        });
      }
    }

    configureWritingActions(actions, clearDrawing, checkDrawing, exploring) {
      if (!this.gameHud) return;
      if (!this.writingActionLayer) {
        const layer = document.createElement('div');
        layer.setAttribute('role', 'group');
        layer.setAttribute('aria-label', 'Ações do desenho');
        layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
        this.writingActionButtons = Array.from({ length: 2 }, () => {
          const button = document.createElement('button');
          button.type = 'button';
          button.style.cssText = 'position:fixed;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:none';
          button.addEventListener('focus', () => { button.style.outline = '3px solid #14213f'; button.style.boxShadow = '0 0 0 3px #fff'; });
          button.addEventListener('blur', () => { button.style.outline = ''; button.style.boxShadow = ''; });
          button.addEventListener('click', () => button.activate?.());
          layer.append(button);
          return button;
        });
        document.body.append(layer);
        this.writingActionLayer = layer;
        const cleanup = () => {
          this.writingActionLayer?.remove();
          this.writingActionLayer = null;
          this.writingActionTargets = [];
        };
        this.events.once('shutdown', cleanup);
        this.events.once('destroy', cleanup);
      }
      const labels = ['Limpar', exploring ? 'Desfazer' : 'Conferir'];
      const callbacks = [clearDrawing, checkDrawing];
      this.writingActionTargets = actions.map((action, index) => {
        const button = this.writingActionButtons[index];
        button.setAttribute('aria-label', labels[index]);
        button.activate = callbacks[index];
        return { button, ...action };
      });
      this.positionWritingActions();
    }

    nextRound() {
      if (this.writingPointerUp) this.detachWritingListeners();
      this.clearRound();
      this.pendingEvaluation = false;
      this.configureExploration();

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
      // An external release is relayed on the connected host channel. Native
      // cancellation still works standalone. Never finish another finger's ink.
      const cancelMouse = event => {
        if (event.type === 'pointercancel' && event.pointerType !== 'mouse') return;
        const mouse = this.input.mousePointer;
        if (mouse) this.writingPointerUpOutside(mouse);
      };
      window.addEventListener('aprincar-mouse-cancel', cancelMouse);
      canvas.addEventListener('pointercancel', cancelMouse);
      this.writingViewportObserver = new ResizeObserver(() => {
        const { width, height } = parent.getBoundingClientRect();
        if (width > 0 && height > 0 &&
            (Math.abs(width - this.scale.width) >= 1 || Math.abs(height - this.scale.height) >= 1)) {
          this.scale.getParentBounds();
          this.scale.refresh();
        }
        this.positionWritingActions();
      });
      this.writingViewportObserver.observe(parent);
      this.writingViewportObserver.observe(canvas);
      const cleanup = () => {
        window.removeEventListener('aprincar-mouse-cancel', cancelMouse);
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
      this.rebuildBoard(previous);
    }

    rebuildBoard(previous) {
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

    renderReference(referenceBounds) {
      const layout = this.layout;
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
      this.roundGroup.add([refGfx, letterRef]);
    }

    renderRound(previousState = {}) {
      const exploring = this.exploring;
      this.levelText.setText(exploring ? 'Livre' : `Fase ${this.level}`);
      if (this.modeButton) {
        this.modeButton.textContent = exploring ? 'Com guia' : 'Explorar';
        this.gameHud.querySelector('.aprincar-game-stars').style.visibility = exploring ? 'hidden' : '';
      }
      const guideAlpha = Math.max(0.12, 0.45 - (this.level - 1) * 0.06);
      this.promptText.setText(exploring ? 'Desenhe como quiser.' : `Desenhe a letra ${this.challenge.answer}`);
      // At 568 × 320 the embedded stage is just 102px high. Keep the
      // letter on the board and use the compact lateral actions there.
      const compact = !this.layout.portrait && this.layout.stage.bottom - this.layout.stage.top < 140;
      if (compact) this.layout.touchTarget = 48;
      const layout = this.layout;
      const { drawingBounds, referenceBounds, actions } =
        window.AprincarTraceTools.writingLayout(layout, !exploring && !compact);

      if (referenceBounds) this.renderReference(referenceBounds);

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

      this.roundGroup.add(zoneGfx);
      const zoneCenterX = drawingBounds.left + drawingBounds.width / 2;
      const zoneCenterY = drawingBounds.top + drawingBounds.height / 2;

      if (!exploring) {
        const guideFontSize = window.AprincarLayout.clamp(
          Math.min(drawingBounds.width, drawingBounds.height) * 0.62,
          48,
          layout.portrait ? 220 : 250
        );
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
        this.roundGroup.add(guideGhost);
      }

      const zone = this.add.rectangle(
        zoneCenterX,
        zoneCenterY,
        drawingBounds.width,
        drawingBounds.height,
        0xffffff,
        0.001
      ).setInteractive();

      this.handwritingGraphics = this.add.graphics();

      this.roundGroup.add([zone, this.handwritingGraphics]);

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
          this.statusText.setText(exploring ? '' : 'Traço registrado. Toque em Conferir.');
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
        exploring ? 'Desfazer' : 'Conferir', exploring ? '__undo__' : '__check__', C.sun, 'action');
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
      const clearDrawing = () => {
        if (this.locked || this.roundPauseOpen || this.pendingEvaluation || this.activeStroke || exploring !== this.exploring) return;
        this.strokes = [];
        redrawInk();
        this.activeStroke = null;
        this.strokePointerId = null;
        current = null; previous = null;
        this.statusText.setText('');
        this.gameFeedback?.removeAttribute('data-result');
        this.updateState({ strokeCount: 0, lastGesture: 'clear' });
      };
      clear.on('pointerup', pointer => { if (releaseAction(pointer, clear)) clearDrawing(); });

      check.removeAllListeners('pointerup');
      check.on('pointerdown', pointer => armAction(pointer, check));
      const checkDrawing = async () => {
        if (this.locked || this.roundPauseOpen || this.pendingEvaluation || this.activeStroke || exploring !== this.exploring) return;
        if (exploring) {
          this.strokes.pop();
          redrawInk();
          this.statusText.setText('');
          this.updateState({ strokeCount: this.strokes.length, lastGesture: 'undo' });
          return;
        }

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
          }, {
            retryMessage: !this.strokes.length
              ? 'Desenhe a letra primeiro.'
              : assessment === 'inconclusive'
                ? 'Continue o traço e confira.'
                // Ink refused before is still there: writing over it cannot help.
                : this.refusedInk === this.strokes
                  ? 'Toque em Limpar e tente de novo.'
                  : reminders[this.challenge.answer]
          });
          if (assessment === 'retry') this.refusedInk = this.strokes;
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
      };
      check.on('pointerup', pointer => { if (releaseAction(pointer, check)) return checkDrawing(); });
      this.configureWritingActions(actions, clearDrawing, checkDrawing, exploring);

      window.__APRINCAR_GAME_STATE__ = {
        ...previousState,
        mode: 'handwriting',
        variant: exploring ? 'exploration' : 'letters',
        familyId: 'literacy',
        objective: exploring ? 'Desenhe como quiser.' : CFG.objective,
        level: this.level,
        challenge: exploring ? {} : this.challenge,
        targets: this.testTargets,
        drawingBounds,
        referenceBounds,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        strokeCount: this.strokes.length,
        attempts: exploring ? 0 : this.attempts
      };
      this.updateState({ inputReady: !this.locked && !this.pendingEvaluation });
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
