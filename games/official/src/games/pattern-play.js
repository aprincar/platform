// Trem dos Padrões — um único conjunto de opções suporta tap ou drag.
(() => {
  const { C, FONT } = window.AprincarConstants;
  const PALETTE = [C.purple, C.coral, C.sun, C.leaf, C.sky];
  // White on purple, dark ink on the brighter colors; the symbol still matters independently of color.
  const symbolInk = color => color === C.purple ? '#ffffff' : '#111827';
  const TOKEN_COLORS = { '●': 0, '▲': 1, '■': 2, '◆': 3, '★': 4 };
  const TOKEN_NAMES = { '●': 'círculo', '▲': 'triângulo', '■': 'quadrado', '◆': 'losango', '★': 'estrela' };

  class PatternPlayScene extends window.AprincarBaseScene {
    clearPatternControls() {
      this.patternControlObserver?.disconnect();
      this.patternControls?.remove();
      this.patternControls = null;
    }

    createPatternControls(sequence) {
      const focused = this.patternControls?.contains(document.activeElement);
      const selected = focused ? document.activeElement.getAttribute('aria-label') : null;
      this.clearPatternControls();
      const layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      const description = document.createElement('p');
      description.setAttribute('aria-label', 'Peças do trem');
      const spoken = sequence.map(token => TOKEN_NAMES[token] || token);
      spoken.splice(this.challenge.missingIndex, 0, 'espaço vazio');
      description.textContent = `Peças do trem: ${spoken.join(', ')}. Falta uma peça.`;
      description.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      const choices = document.createElement('div');
      choices.setAttribute('role', 'group');
      choices.setAttribute('aria-label', 'Opções do padrão');
      choices.style.cssText = 'position:fixed;inset:0;pointer-events:none';
      layer.append(description, choices);
      document.body.append(layer);
      this.patternControls = layer;
      this.patternChoices = choices;
      this.patternControlTargets = [];
      this.patternControlObserver = new ResizeObserver(() => this.positionPatternControls());
      this.patternControlObserver.observe(this.game.canvas);
      if (!this.patternControlCleanupRegistered) {
        this.patternControlCleanupRegistered = true;
        this.events.once('shutdown', () => { this.clearPatternControls(); this.patternControlCleanupRegistered = false; });
        this.events.once('destroy', () => this.clearPatternControls());
      }
      return { focused, selected };
    }

    addPatternControl(token, x, y, size) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', `Escolher ${TOKEN_NAMES[token] || token}`);
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:50%;pointer-events:none';
      button.addEventListener('focus', () => { button.style.outline = '3px solid #14213f'; button.style.boxShadow = '0 0 0 6px #fff'; });
      button.addEventListener('blur', () => { button.style.outline = ''; button.style.boxShadow = ''; });
      button.addEventListener('click', () => {
        if (this.locked || this.patternRenderPending) return;
        this.updateState({ lastGesture: 'keyboard' });
        this.submitResult(token === this.challenge.answer, {
          selected: token, target: this.challenge.answer, interaction: 'keyboard'
        });
      });
      this.patternChoices.append(button);
      this.patternControlTargets.push({ button, x, y, size });
    }

    positionPatternControls() {
      if (!this.patternControlTargets) return;
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, size } of this.patternControlTargets) {
        Object.assign(button.style, { left: `${rect.left + (x - size / 2) * sx}px`,
          top: `${rect.top + (y - size / 2) * sy}px`, width: `${size * sx}px`, height: `${size * sy}px` });
      }
    }

    recordEvidence(ok, metadata = {}) {
      return this.recordOutcome(ok ? 'success' : 'failure', { ...metadata, patternLength: this.challenge.motif.length, scaffold: Boolean(this.patternHintLayer) }, { skillId: patternSkillFor(this.challenge) });
    }

    clearPatternHint() {
      this.patternHintObserver?.disconnect();
      this.patternHintLayer?.remove();
      this.patternHintLayer = null;
    }

    async submitResult(ok, metadata = {}) {
      if (this.locked) return;
      if (!await super.submitResult(ok, metadata)) return;
      if (this.patternRenderPending) this.updateState({ inputReady: false });
      if (!this.statusText?.active) return;
      this.statusText.setText(ok ? `Isso! Repete de ${this.challenge.motif.length} em ${this.challenge.motif.length}.`
        : this.patternHintLayer ? 'Veja o grupo que se repete.' : 'Olhe o começo do trem.');
    }

    showRoundAssistance() {
      if (this.patternHintLayer) return;
      const { carWidth, carHeight, railY, positions, missingIndex } = this.patternGeometry;
      const motifLength = this.challenge.motif.length;
      const layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      layer.setAttribute('aria-hidden', 'true');
      const units = [];
      // Outline each contiguous part of a repetition; never cover the gap.
      for (let start = 0; start < positions.length; start += motifLength) {
        const end = Math.min(start + motifLength, positions.length);
        let first = start;
        while (first < end) {
          if (first === missingIndex) { first++; continue; }
          let last = first;
          while (last + 1 < end && last + 1 !== missingIndex) last++;
          const count = last - first + 1;
          const bar = document.createElement('span');
          bar.dataset.patternUnit = String(units.length + 1);
          bar.dataset.complete = String(count === motifLength);
          bar.style.cssText = 'position:absolute;pointer-events:none;box-sizing:border-box;border:3px ' +
            (count === motifLength ? 'solid' : 'dashed') + ' #166534;border-bottom:0;border-radius:5px 5px 0 0';
          layer.append(bar);
          units.push({bar, left: positions[first] - carWidth / 2,
            top: railY - carHeight / 2 - 14, width: positions[last] - positions[first] + carWidth});
          first = last + 1;
        }
      }
      if (units.length === 0) return;
      document.body.append(layer);
      this.roundVisualCueShown = true;
      this.patternHintLayer = layer;
      const position = () => {
        const rect = this.game.canvas.getBoundingClientRect();
        const sx = rect.width / this.scale.gameSize.width;
        const sy = rect.height / this.scale.gameSize.height;
        units.forEach(({bar, left, top, width}) => Object.assign(bar.style, {
          left: rect.left + left * sx + 'px', top: rect.top + top * sy + 'px',
          width: width * sx + 'px', height: 10 * sy + 'px'
        }));
      };
      this.patternHintObserver = new ResizeObserver(position);
      this.patternHintObserver.observe(this.game.canvas);
      position();
      if (!this.patternHintCleanupRegistered) {
        this.patternHintCleanupRegistered = true;
        this.events.once('shutdown', () => { this.clearPatternHint(); this.patternHintCleanupRegistered = false; });
        this.events.once('destroy', () => this.clearPatternHint());
      }
    }

    nextRound() {
      this.clearPatternHint();
      this.patternGestures = [];
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generatePatternChallenge({ rng, seed, level: this.level });
      this.promptText.setText(this.challenge.missingIndex === this.challenge.sequence.length
        ? 'Qual peça continua o padrão?' : 'Qual peça falta no padrão?');
      this.renderRound();
      this.observePatternViewport();
    }

    observePatternViewport() {
      if (this.patternViewportObserver) return;
      const parent = this.game.canvas.parentElement;
      if (!parent) return;
      // Some embedded browsers miss Phaser's window resize notification.
      // Observe the actual game surface, not the canvas we resize ourselves.
      this.patternViewportObserver = new ResizeObserver(() => {
        const { width, height } = parent.getBoundingClientRect();
        if (width <= 0 || height <= 0 ||
            (Math.abs(width - this.scale.width) < 1 && Math.abs(height - this.scale.height) < 1)) return;
        this.scale.getParentBounds();
        this.scale.refresh();
      });
      this.patternViewportObserver.observe(parent);
      const cleanup = () => {
        this.patternViewportObserver?.disconnect();
        this.patternViewportObserver = null;
      };
      this.events.once('shutdown', cleanup);
      this.events.once('destroy', cleanup);
    }

    onViewportResize() {
      if (!this.challenge || !this.roundGroup) return;
      const previous = window.__APRINCAR_GAME_STATE__;
      if (previous?.viewport?.width === this.layout.width &&
          previous?.viewport?.height === this.layout.height) return;

      // Rebuild only the visual objects. clearRound would reset learning
      // evidence, attempts, feedback, and the in-flight submission lock.
      const restoreHint = Boolean(this.patternHintLayer);
      this.clearPatternHint();
      const cancelGesture = this.patternGestures.some(gesture => gesture.isDown);
      this.patternGestures.forEach(gesture => gesture.destroy());
      this.patternGestures = [];
      this.roundGroup.destroy(true);
      if (cancelGesture) {
        this.input.resetPointers();
        for (const pointer of this.input.manager.pointers) this.input.setDragState(pointer, 0);
      }
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.renderRound(previous);
      if (restoreHint) this.showRoundAssistance();
    }

    renderRound(previous = {}) {
      this.patternRenderPending = true;
      const layout = this.layout;
      const stage = layout.stage;
      const sequence = this.challenge.sequence || [];
      const options = this.challenge.options || [];
      const restoreFocus = this.createPatternControls(sequence);

      // In a short landscape iframe, a second vertical row falls under the
      // footer. Use the horizontal room for the train and choices side by side.
      const actualStageHeight = stage.bottom - stage.top;
      const compactLandscape = !layout.portrait && actualStageHeight < 230;
      const optionAreaWidth = compactLandscape
        ? options.length * Math.max(layout.touchTarget, 68) + Math.max(0, options.length - 1) * 12 + 8
        : stage.width;
      const trainWidth = compactLandscape ? stage.width - optionAreaWidth - 12 : stage.width;
      const stripTop = stage.top + 20;
      const stripHeight = window.AprincarLayout.clamp(
        stage.height * 0.28,
        120,
        layout.portrait ? 170 : 150
      );
      const railY = compactLandscape ? stage.top + actualStageHeight / 2 + 6 : stripTop + stripHeight * 0.55;
      const visibleCars = sequence.length;
      const availableWidth = trainWidth - 12;
      // Reserve the full hit area of the empty wagon before distributing
      // visible wagons, so the last symbol cannot be obscured by the slot.
      const minGap = 4;
      const carWidth = window.AprincarLayout.clamp(Math.min(
        (availableWidth - layout.touchTarget - minGap * visibleCars) / visibleCars,
        (availableWidth - 12 - minGap * visibleCars) / (visibleCars + 1)
      ), 18, layout.portrait ? 52 : 62);
      const carHeight = window.AprincarLayout.clamp(carWidth * 0.72, 24, 48);
      const targetSize = Math.max(layout.touchTarget, carWidth + 12);
      const gap = Math.max(minGap, (availableWidth - carWidth * visibleCars - targetSize) / visibleCars);
      const totalWidth = carWidth * visibleCars + targetSize + gap * visibleCars;
      const startX = stage.left + trainWidth / 2 - totalWidth / 2 + carWidth / 2;
      const missingIndex = this.challenge.missingIndex ?? sequence.length;
      const positions = Array.from({ length: visibleCars + 1 }, (_, index) =>
        startX + index * (carWidth + gap) + (index > missingIndex ? targetSize - carWidth : 0));
      this.patternGeometry = {startX, carWidth, carHeight, gap, railY, sequenceLength: visibleCars, positions, missingIndex};

      const track = this.add.graphics();
      track.lineStyle(layout.portrait ? 3 : 4, 0x94a3b8, 0.8);
      track.lineBetween(
        stage.left + 4,
        railY + carHeight * 0.46,
        stage.left + trainWidth - 4,
        railY + carHeight * 0.46
      );
      this.roundGroup.add(track);

      sequence.forEach((token, index) => {
        const positionIndex = index < missingIndex ? index : index + 1;
        const x = positions[positionIndex];
        const colorIndex = TOKEN_COLORS[token] ?? index % PALETTE.length;
        const color = PALETTE[colorIndex];

        const wagon = this.add.graphics();
        wagon.fillStyle(color, 0.92);
        wagon.fillRoundedRect(
          x - carWidth / 2,
          railY - carHeight / 2,
          carWidth,
          carHeight,
          Math.min(10, carHeight * 0.2)
        );
        const symbol = this.add.text(x, railY, token, {
          fontFamily: FONT,
          fontSize: `${Math.round(window.AprincarLayout.clamp(carHeight * 0.56, 16, 28))}px`,
          fontStyle: 'bold',
          color: symbolInk(color)
        }).setOrigin(0.5);

        this.roundGroup.add([wagon, symbol]);
      });

      const targetX = positions[missingIndex] + (targetSize - carWidth) / 2;
      const targetY = railY;

      const targetGfx = this.add.graphics();
      targetGfx.fillStyle(0xe2e8f0, 0.78);
      targetGfx.fillRoundedRect(
        targetX - targetSize / 2,
        targetY - targetSize / 2,
        targetSize,
        targetSize,
        12
      );
      targetGfx.lineStyle(3, 0x8b5cf6, 0.75);
      targetGfx.strokeRoundedRect(
        targetX - targetSize / 2,
        targetY - targetSize / 2,
        targetSize,
        targetSize,
        12
      );
      const question = this.add.text(targetX, targetY, '?', {
        fontFamily: FONT,
        fontSize: `${Math.round(targetSize * 0.46)}px`,
        fontStyle: 'bold',
        color: '#64748b'
      }).setOrigin(0.5);

      this.roundGroup.add([targetGfx, question]);
      this.target('pattern-slot', targetX, targetY, targetSize, targetSize, 'drop-zone');

      const optionsTop = stripTop + stripHeight + 24;
      const optionBounds = compactLandscape
        ? { left: stage.right - optionAreaWidth, top: stage.top, width: optionAreaWidth, height: actualStageHeight }
        : { left: stage.left, top: optionsTop, width: stage.width,
          height: Math.max(layout.touchTarget + 24, stage.bottom - optionsTop - 12) };
      const optionSlots = window.AprincarLayout.row(options.length, optionBounds, {
        gap: layout.portrait || compactLandscape ? 12 : 18,
        minWidth: layout.touchTarget,
        maxWidth: layout.portrait ? 82 : 96
      });

      options.forEach((tokenValue, index) => {
        const slot = optionSlots[index];
        const colorIndex = TOKEN_COLORS[tokenValue] ?? index % PALETTE.length;
        const color = PALETTE[colorIndex];
        const size = Math.max(layout.touchTarget, Math.min(slot.width, 82));
        const tokenContainer = this.add.container(slot.x, slot.y);
        const circle = this.add.circle(0, 0, size / 2, color);
        const tokenText = this.add.text(0, 0, tokenValue, {
          fontFamily: FONT,
          fontSize: `${Math.round(size * 0.46)}px`,
          fontStyle: 'bold',
          color: symbolInk(color)
        }).setOrigin(0.5);

        tokenContainer.add([circle, tokenText]);
        tokenContainer.setSize(size, size);
        this.roundGroup.add(tokenContainer);

        this.target(tokenValue, slot.x, slot.y, size, size, 'choice');
        this.target(tokenValue, slot.x, slot.y, size, size, 'drag-source');
        this.addPatternControl(tokenValue, slot.x, slot.y, size);

        const restore = () => {
          tokenContainer.x = slot.x;
          tokenContainer.y = slot.y;
          tokenContainer.setScale(1);
        };

        this.patternGestures.push(window.AprincarInputGestures.attachTapOrDrag(this, tokenContainer, {
          threshold: 10,
          onDragStart: () => {
            if (!this.locked) tokenContainer.setScale(1.06);
          },
          onDrag: (pointer) => {
            if (this.locked) return;
            tokenContainer.x = pointer.x;
            tokenContainer.y = pointer.y;
          },
          onDragEnd: (pointer) => {
            if (this.locked || window.AprincarInputGestures.isCancelled(pointer)) {
              restore();
              return;
            }

            const inSlot =
              Math.abs(tokenContainer.x - targetX) <= targetSize * 0.72 &&
              Math.abs(tokenContainer.y - targetY) <= targetSize * 0.72;

            if (inSlot) {
              this.updateState({ lastGesture: 'drag' });
              this.submitResult(tokenValue === this.challenge.answer, {
                selected: tokenValue,
                target: this.challenge.answer,
                interaction: 'drag'
              });
            } else {
              restore();
              this.updateState({ lastGesture: 'drag-cancel' });
            }
          },
          onTap: () => {
            if (this.locked) return;
            this.updateState({ lastGesture: 'tap' });
            this.submitResult(tokenValue === this.challenge.answer, {
              selected: tokenValue,
              target: this.challenge.answer,
              interaction: 'tap'
            });
          }
        }));
      });

      const state = {
        ...previous,
        mode: 'pattern',
        variant: 'train',
        familyId: 'logic',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        inputReady: false,
        patternGeometry: this.patternGeometry
      };
      window.__APRINCAR_GAME_STATE__ = state;
      this.positionPatternControls();
      if (restoreFocus.focused) {
        const match = this.patternControlTargets.find(({button}) => button.getAttribute('aria-label') === restoreFocus.selected);
        (match || this.patternControlTargets[0])?.button.focus();
      }
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        if (window.__APRINCAR_GAME_STATE__ !== state || !this.scene.isActive()) return;
        this.patternRenderPending = false;
        if (!this.locked) this.updateState({ inputReady: true });
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(PatternPlayScene));
})();
