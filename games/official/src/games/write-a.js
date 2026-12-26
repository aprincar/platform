// Ateliê de Letras — Escola de Escrita
(() => {
  const { C, FONT } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;

  class HandwritingScene extends window.AprincarBaseScene {
    nextRound() {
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

      this.handwritingGraphics = this.add.graphics().lineStyle(
        layout.portrait ? 10 : 12,
        C.blue,
        0.9
      );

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

      this.strokes = [];
      let current = null;
      let previous = null;

      zone.on('pointerdown', (pointer) => {
        if (this.locked || this.pendingEvaluation) return;
        current = [];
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
          !current ||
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

      this.input.on('pointerup', () => {
        if (!this.locked && !this.pendingEvaluation && current?.length >= 2) {
          this.statusText.setText('Traço registrado. Toque em Conferir.');
          this.gameFeedback?.removeAttribute('data-result');
        }
        current = null;
        previous = null;
        this.updateState({ strokeCount: this.strokes.length, inputReady: !this.locked && !this.pendingEvaluation });
      });

      const [clearAction, checkAction] = actions;
      const clear = this.addCardButton(clearAction.x, clearAction.y, clearAction.width, clearAction.height,
        'Limpar', '__clear__', C.white, 'action');
      const check = this.addCardButton(checkAction.x, checkAction.y, checkAction.width, checkAction.height,
        'Conferir', '__check__', C.sun, 'action');
      clear.removeAllListeners('pointerup');
      clear.on('pointerup', () => {
        if (this.locked || this.pendingEvaluation) return;
        this.handwritingGraphics.clear();
        this.handwritingGraphics.lineStyle(layout.portrait ? 10 : 12, C.blue, .9);
        this.strokes = [];
        current = null; previous = null;
        this.statusText.setText('');
        this.gameFeedback?.removeAttribute('data-result');
        this.updateState({ strokeCount: 0, lastGesture: 'clear' });
      });

      check.removeAllListeners('pointerup');
      check.on('pointerup', async () => {
        if (this.locked || this.pendingEvaluation) return;

        this.pendingEvaluation = true;
        this.updateState({ inputReady: false });
        try {
          const result = await aprincar.capability.request('handwriting.evaluate', {
            symbol: this.challenge.answer,
            strokes: this.strokes
          });

          this.pendingEvaluation = false;
          await this.submitResult(!!result?.recognized, {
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
        strokeCount: 0,
        attempts: this.attempts,
        inputReady: true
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
