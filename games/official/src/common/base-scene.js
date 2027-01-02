// Base Game Scene providing standardized infrastructure and SDK bridge
(() => {
  const CFG = window.APRINCAR_GAME_CONFIG;
  const BRAND = window.APRINCAR_BRAND;
  const FONT = BRAND.fontFamily;
  const C = {
    bg: 0xf8fbff,
    purple: 0x7c3aed,
    blue: 0x2563eb,
    coral: 0xef4444,
    orange: 0xf59e0b,
    sun: 0xfbbf24,
    leaf: 0x10b981,
    sky: 0x0ea5e9,
    ink: '#14213f',
    white: 0xffffff
  };

  class AprincarBaseScene extends Phaser.Scene {
    constructor(sceneKey = 'main') {
      super(sceneKey);
      this.level = 1;
      this.attempts = 0;
      this.consecutiveFailures = 0;
      this.roundVisualCueShown = false;
      this.locked = false;
      this.stars = 0;
      this.testTargets = [];
      this.challenge = null;
      this.completedInVisit = 0;
      this.roundPauseOpen = false;
      this.roundSaveAllowed = true;
      this.roundDemo = false;
      this.sceneEpoch = 0;
      this.mobileFirst = CFG.mobileFirst === true;
      this.embeddedHud = this.mobileFirst && window.parent !== window;
    }

    async create() {
      const epoch = ++this.sceneEpoch;
      const invalidate = () => { if (this.sceneEpoch === epoch) this.sceneEpoch++; };
      this.events.once('shutdown', invalidate);
      this.events.once('destroy', invalidate);
      this.cameras.main.setBackgroundColor(C.bg);
      this.createChrome();

      if (this.mobileFirst) {
        this.scale.on('resize', () => {
          // When a phone turns, Phaser refreshes with the size it knew before, then
          // records the new one and never notices the difference. Use it right away.
          const { parentSize, gameSize } = this.scale;
          if (Math.abs(parentSize.width - gameSize.width) >= 1 || Math.abs(parentSize.height - gameSize.height) >= 1) {
            this.scale.refresh();
            return;
          }
          this.layoutChrome();
          if (!this.roundPauseOpen && typeof this.onViewportResize === 'function') this.onViewportResize();
        });
      }

      const session = await aprincar.session.start({ mode: CFG.mode });
      if (epoch !== this.sceneEpoch) return;
      this.configurePractice?.(session);
      if (CFG.roundSession) {
        try {
          const previous = await window.AprincarRoundSession.restore();
          if (epoch !== this.sceneEpoch) return;
          this.level = previous.level;
          this.roundDemo = previous.demo;
        } catch (error) {
          if (epoch !== this.sceneEpoch) return;
          this.roundSaveAllowed = false;
          console.warn('Could not restore round progress', error);
        }
      }
      this.nextRound();
      if (CFG.roundSession && !this.roundSaveAllowed) {
        this.roundPauseOpen = true;
        this.locked = true;
        this.updateState({ inputReady: false, progressStatus: 'unconfirmed' });
        this.scene.pause();
        window.AprincarRoundSession.offer(() => {
          this.roundPauseOpen = false;
          this.locked = false;
          this.scene.resume();
          this.updateState({ inputReady: true });
        }, 'Não foi possível recuperar sua fase. Nesta visita, a fase não será guardada.');
      }
    }

    saveRoundProgress(nextLevel) { return window.AprincarRoundSession.save(nextLevel); }

    createChrome() {
      if (this.embeddedHud) {
        this.createEmbeddedHud();
        this.layoutChrome();
        return;
      }
      this.headerShadow = this.add.rectangle(0, 0, 1, 1, 0x0f172a, 0.06);
      this.headerBackground = this.add.rectangle(0, 0, 1, 1, C.white).setStrokeStyle(1, 0xdce8f7);
      BRAND.addPhaser(this, this.mobileFirst ? 14 : 22, this.mobileFirst ? 14 : 16);

      this.titleText = this.add.text(0, 0, CFG.name, {
        fontFamily: FONT,
        fontSize: this.mobileFirst ? '20px' : '26px',
        fontStyle: 'bold',
        color: C.ink,
        align: 'center'
      }).setOrigin(0.5, 0);

      this.levelText = this.add.text(0, 0, 'Fase 1', {
        fontFamily: FONT,
        fontSize: this.mobileFirst ? '14px' : '17px',
        fontStyle: 'bold',
        color: '#2563EB'
      }).setOrigin(1, 0);

      this.promptText = this.add.text(0, 0, '', {
        fontFamily: FONT,
        fontSize: this.mobileFirst ? '23px' : '28px',
        fontStyle: 'bold',
        color: C.ink,
        align: 'center'
      }).setOrigin(0.5, 0);

      this.statusText = this.add.text(0, 0, '', {
        fontFamily: FONT,
        fontSize: this.mobileFirst ? '17px' : '22px',
        fontStyle: 'bold',
        color: '#2563EB',
        align: 'center'
      }).setOrigin(0.5);

      this.starText = this.add.text(0, 0, '★ 0', {
        fontFamily: FONT,
        fontSize: this.mobileFirst ? '17px' : '22px',
        fontStyle: 'bold',
        color: '#F59E0B'
      });

      this.layoutChrome();
    }

    createEmbeddedHud() {
      // The App already owns the game title and exit/help/audio controls.
      // Use sharp, semantic HTML for instructions and progress instead of
      // repeating the title/brand on the low-resolution canvas.
      const hud = document.createElement('section');
      hud.className = 'aprincar-embedded-hud';
      hud.setAttribute('aria-label', 'Instruções da partida');
      const header = document.createElement('div');
      header.className = 'aprincar-game-progress';
      const phase = document.createElement('span');
      phase.className = 'aprincar-game-phase';
      const stars = document.createElement('span');
      stars.className = 'aprincar-game-stars';
      header.append(phase);
      const prompt = document.createElement('p');
      prompt.className = 'aprincar-game-prompt';
      prompt.setAttribute('aria-live', 'polite');
      const footer = document.createElement('div');
      footer.className = 'aprincar-game-feedback-area';
      const feedback = document.createElement('div');
      feedback.className = 'aprincar-game-feedback';
      // Counting already has a dedicated live region for each answer/count.
      if (CFG.mode !== 'counting' || CFG.variant !== 'animals') feedback.setAttribute('role', 'status');
      else feedback.setAttribute('aria-live', 'polite');
      footer.append(feedback);
      const replay = window.AprincarInstructions.createReplayButton(
        () => prompt.textContent || '',
        message => {
          if (feedback.textContent && !feedback.hasAttribute('data-instruction-notice')) return;
          feedback.textContent = message;
          feedback.setAttribute('data-instruction-notice', '');
        },
        () => {
          if (!feedback.hasAttribute('data-instruction-notice')) return;
          feedback.textContent = '';
          feedback.removeAttribute('data-instruction-notice');
        }
      );
      header.append(replay, stars);
      hud.append(header, prompt, footer);
      document.body.append(hud);
      this.gameHud = hud;
      this.gameFeedback = feedback;
      const text = (element, initial = '') => {
        const value = {
          get active() { return element.isConnected; },
          setText(next) {
            element.textContent = String(next ?? '');
            return value;
          }
        };
        value.setText(initial);
        return value;
      };
      this.levelText = text(phase, 'Fase 1');
      this.starText = text(stars, '★ 0');
      this.promptText = text(prompt);
      this.statusText = text(feedback);
      const cleanup = () => {
        window.AprincarInstructions.stop();
        hud.remove();
      };
      this.events.once('shutdown', cleanup);
      this.events.once('destroy', cleanup);
    }

    layoutChrome() {
      if (this.embeddedHud) {
        const layout = window.AprincarLayout.metrics(this);
        this.layout = layout;
        this.gameHud.style.setProperty('--game-hud-header', layout.header.height + 'px');
        this.gameHud.style.setProperty('--game-hud-prompt', (layout.stage.top - layout.header.height) + 'px');
        this.gameHud.style.setProperty('--game-hud-footer', layout.footer.height + 'px');
        return;
      }
      if (!this.mobileFirst) {
        this.headerBackground.setPosition(480, 50).setSize(960, 100);
        this.titleText.setPosition(480, 18).setWordWrapWidth(560);
        this.levelText.setPosition(910, 26);
        this.promptText.setPosition(480, 114).setWordWrapWidth(840);
        this.statusText.setPosition(480, 580).setWordWrapWidth(720);
        this.starText.setPosition(32, 574);
        return;
      }

      const layout = window.AprincarLayout.metrics(this);
      this.layout = layout;
      this.headerShadow
        .setPosition(layout.header.x, layout.header.y + 3)
        .setSize(layout.header.width, layout.header.height);
      this.headerBackground
        .setPosition(layout.header.x, layout.header.y)
        .setSize(layout.header.width, layout.header.height);

      const compactHeader = layout.width < 500;
      const titleWidth = compactHeader ? layout.width - layout.padding * 2 : layout.width - 290;
      this.titleText
        .setPosition(layout.width / 2, compactHeader ? 58 : 8)
        .setWordWrapWidth(titleWidth);

      this.levelText.setPosition(layout.width - layout.padding, 18);
      this.promptText
        .setPosition(layout.prompt.x, layout.prompt.y)
        .setWordWrapWidth(layout.prompt.width);

      this.statusText
        .setPosition(layout.footer.x, layout.height - 34)
        .setWordWrapWidth(Math.max(160, layout.footer.width - 110));

      // Keep progress visible without covering controls in short landscape.
      // The phase and stars share the right side of the standalone header.
      if (layout.landscape && layout.height <= 400) {
        this.starText.setOrigin(1, 0).setPosition(layout.width - layout.padding, 38);
      } else {
        this.starText.setOrigin(0, 0).setPosition(layout.padding, layout.height - 42);
      }
    }

    updateState(values = {}) {
      if (!window.__APRINCAR_GAME_STATE__) window.__APRINCAR_GAME_STATE__ = {};
      Object.assign(window.__APRINCAR_GAME_STATE__, values);
    }

    clearRound() {
      window.AprincarInstructions.stop();
      this.input.off('dragstart');
      this.input.off('drag');
      this.input.off('dragend');
      this.input.off('pointerdown');
      this.input.off('pointermove');
      this.input.off('pointerup');
      if (this.roundAssistanceHint) {
        this.tweens.killTweensOf(this.roundAssistanceHint);
        this.roundAssistanceHint = null;
      }
      if (this.roundGroup) this.roundGroup.destroy(true);
      this.roundGroup = this.add.container(0, 0);
      this.statusText.setText('');
      this.gameFeedback?.removeAttribute('data-result');
      this.gameFeedback?.removeAttribute('data-instruction-notice');
      this.locked = false;
      this.attempts = 0;
      this.roundVisualCueShown = false;
      this.consecutiveFailures = 0;
      this.testTargets = [];
      this.challenge = null;
      if (this.mobileFirst) this.layout = window.AprincarLayout.metrics(this);
    }

    target(value, x, y, w, h, kind) {
      this.testTargets.push({ value, x, y, w, h, kind });
    }

    addCardButton(x, y, w, h, label, value, color = C.white, kind = 'action') {
      if (this.mobileFirst) {
        const minimum = this.layout?.touchTarget ?? 52;
        w = Math.max(w, minimum);
        h = Math.max(h, minimum);
      }

      const shadow = this.add.graphics();
      shadow.fillStyle(0x0f172a, 0.08);
      shadow.fillRoundedRect(x - w / 2, y - h / 2 + 4, w, h, Math.min(18, h / 3));

      const visual = this.add.graphics();
      visual.fillStyle(color, 1);
      visual.fillRoundedRect(x - w / 2, y - h / 2, w, h, Math.min(18, h / 3));
      visual.lineStyle(2, color === C.white ? 0xdce8f7 : color, 1);
      visual.strokeRoundedRect(x - w / 2, y - h / 2, w, h, Math.min(18, h / 3));

      const box = this.add.rectangle(x, y, w, h, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      const isYellow = color === C.sun || color === C.orange;
      const text = this.add.text(x, y, label, {
        fontFamily: FONT,
        fontSize: `${Math.min(this.mobileFirst ? 26 : 32, h * 0.40)}px`,
        fontStyle: 'bold',
        color: color === C.white || isYellow ? C.ink : '#ffffff',
        align: 'center'
      }).setOrigin(0.5);

      this.roundGroup.add([shadow, visual, box, text]);
      this.target(kind === 'action' ? label : value, x, y, w, h, kind);
      box.on('pointerup', pointer => { if (!window.AprincarInputGestures.isCancelled(pointer)) this.choose(value, box); });
      return box;
    }

    choose(value, source) {
      if (this.locked) return;
      this.submitResult(value === this.challenge.answer, {
        selected: value,
        target: this.challenge.answer,
        sourceX: source?.x
      });
    }

    async recordOutcome(result, metadata = {}, options = {}) {
      const epoch = this.sceneEpoch;
      const failuresBeforeAttempt = this.consecutiveFailures;
      // A visible writing model is permanent guidance, distinct from a
      // correction hint. An inconclusive check neither adds nor clears failures.
      const writing = CFG.mode === 'handwriting' || CFG.mode === 'prewriting';
      const retry = (writing || result !== 'observed') && failuresBeforeAttempt > 0;
      const visualCueShown = (writing || result !== 'observed') && this.roundVisualCueShown === true;
      const assistance = options.assistance ?? (visualCueShown ? 'visual-cue' : writing ? 'guided' : 'none');
      const independent = options.independent ??
        (!writing && (result === 'observed' || failuresBeforeAttempt === 0));

      this.attempts += 1;
      const payload = {
        skillId: options.skillId ?? CFG.skillId,
        result,
        independent,
        assistance,
        difficulty: options.difficulty ?? this.challenge?.difficulty ?? 0.35,
        confidence: options.confidence ?? (result === 'failure' ? 0.8 : 0.95),
        attempts: this.attempts,
        metadata: { level: this.level, ...metadata, retry, visualCueShown }
      };

      const response = await aprincar.evidence.submit(payload);
      if (response?.accepted !== true) throw new Error('Evidence acknowledgement missing');
      if (epoch !== this.sceneEpoch) return response;

      if (result === 'failure') this.consecutiveFailures += 1;
      else if (result === 'success') this.consecutiveFailures = 0;

      this.updateState({
        attempts: this.attempts,
        independent: payload.independent,
        assistance: payload.assistance
      });

      return response;
    }

    async recordEvidence(ok, metadata = {}) {
      return this.recordOutcome(ok ? 'success' : 'failure', metadata);
    }

    showRoundAssistance() {
      if (this.roundAssistanceHint?.active) return;
      const correctTarget = this.testTargets.find(
        (target) => target.kind === 'choice' && target.value === this.challenge?.answer
      );
      if (!correctTarget) return;
      const hint = window.AprincarFeedback?.showAssistanceHint?.(this, correctTarget);
      if (!hint) return;
      this.roundAssistanceHint = hint;
      this.roundVisualCueShown = true;
    }

    async submitResult(ok, metadata = {}, { retryMessage } = {}) {
      if (this.locked) return false;
      const epoch = this.sceneEpoch;
      const inconclusive = metadata.assessment === 'inconclusive';
      if (inconclusive) ok = false;
      this.locked = true;
      this.updateState({ evidenceStatus: 'pending', inputReady: false });
      window.AprincarInstructions.stop();
      this.gameFeedback?.removeAttribute('data-instruction-notice');
      this.gameFeedback?.removeAttribute('data-result');
      this.statusText.setText('Guardando resposta...');
      try {
        const evidence = inconclusive
          ? await this.recordOutcome('observed', metadata, { confidence: 0, independent: false })
          : await this.recordEvidence(ok, metadata);
        if (epoch !== this.sceneEpoch) return false;
        if (ok) {
          if (typeof evidence?.evidenceId !== 'string' || !evidence.evidenceId) throw new Error('Evidence proof missing');
          this.updateState({ rewardStatus: 'pending' });
          const reward = await aprincar.rewards.request({ reason: `${CFG.mode}-round`, amount: 2, proofVersion: 2, evidenceId: evidence.evidenceId });
          if (epoch !== this.sceneEpoch) return false;
          if (!reward?.id && reward?.granted !== true) throw new Error('Reward acknowledgement missing');
        }
      } catch (error) {
        if (epoch !== this.sceneEpoch) return false;
        // A lost reply may follow a successful write. Never send it again here.
        this.statusText.setText('Registro não confirmado. Saia e tente de novo.');
        this.updateState({ evidenceStatus: 'unconfirmed', lastResult: 'error', inputReady: false });
        console.warn('Aprincar result could not be confirmed', error);
        return false;
      }
      this.updateState({ evidenceStatus: 'confirmed', lastResult: inconclusive ? 'inconclusive' : ok ? 'success' : 'failure' });
      this.statusText.setText(ok ? 'Muito bem!' : (retryMessage ?? 'Tente outra vez!'));
      if (this.gameFeedback) this.gameFeedback.dataset.result = inconclusive ? 'inconclusive' : ok ? 'success' : 'retry';
      if (ok) {
        this.stars += 2;
        this.starText.setText(`⭐ ${this.stars}`);
        if (window.AprincarFeedback) {
          const centerX = this.mobileFirst ? this.layout.stage.centerX : 480;
          const centerY = this.mobileFirst ? this.layout.stage.centerY : 320;
          window.AprincarFeedback.celebrate(this, centerX, centerY);
        }
        this.updateState({ rewardStatus: 'granted' });
        let progressWarning = '';
        if (CFG.roundSession && this.roundSaveAllowed) {
          try {
            const saved = await this.saveRoundProgress(this.level + 1);
            if (epoch !== this.sceneEpoch) return false;
            this.roundDemo = saved.demo;
          } catch (error) {
            if (epoch !== this.sceneEpoch) return false;
            this.roundSaveAllowed = false;
            progressWarning = 'Não foi possível guardar sua fase. Peça ajuda a um adulto.';
            console.warn('Could not save round progress', error);
          }
        } else if (CFG.roundSession && !this.roundSaveAllowed) {
          progressWarning = 'Não foi possível guardar sua fase. Peça ajuda a um adulto.';
        }
        window.setTimeout(() => {
          if (epoch !== this.sceneEpoch || !this.scene.isActive()) return;
          this.level++;
          this.completedInVisit++;
          if (CFG.roundSession && (this.completedInVisit >= window.AprincarRoundSession.batchSize || progressWarning)) {
            this.roundPauseOpen = true;
            this.updateState({ inputReady: false, roundPause: true });
            this.scene.pause();
            const warning = progressWarning || (this.roundDemo ? 'Nesta demonstração, a fase não será guardada ao sair.' : '');
            window.AprincarRoundSession.offer(() => {
              this.roundPauseOpen = false;
              this.completedInVisit = 0;
              this.scene.resume();
              this.nextRound();
            }, warning);
          } else this.nextRound();
        }, 800);
      } else {
        if (!inconclusive && window.AprincarAudio) window.AprincarAudio.softError();
        this.locked = false;
        this.updateState({ inputReady: true });
        if (!inconclusive && this.consecutiveFailures >= 2) this.showRoundAssistance();
      }
      return true;
    }

  }

  window.AprincarBaseScene = AprincarBaseScene;
  window.AprincarConstants = { C, FONT };
})();
