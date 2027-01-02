// Mundo das Cores — Ateliê das Cores
(() => {
  const { C } = window.AprincarConstants;
  const COLOR_HEX = {
    violet: C.purple,
    coral: C.coral,
    sun: C.sun,
    leaf: C.leaf,
    sky: C.sky
  };
  // Shapes have a single ink color. The object and boxes carry no hue cue.
  function drawShape(graphics, shape, x, y, r) {
    graphics.fillStyle(0x14213f, 1);
    if (shape === 'circle') graphics.fillCircle(x, y, r);
    if (shape === 'square') graphics.fillRect(x - r, y - r, r * 2, r * 2);
    if (shape === 'triangle') graphics.fillTriangle(x, y - r, x + r, y + r, x - r, y + r);
    if (shape === 'diamond' || shape === 'star') {
      const n = shape === 'star' ? 10 : 4;
      const points = Array.from({ length: n }, (_, i) => {
        const a = i * 2 * Math.PI / n;
        const radius = shape === 'star' && i % 2 ? r * 0.46 : r * 1.12;
        return { x: x + radius * Math.sin(a), y: y - radius * Math.cos(a) };
      });
      graphics.fillPoints(points, true);
    }
  }

  class ColorMatchScene extends window.AprincarBaseScene {
    removeRoundControls() {
      this.controlObserver?.disconnect();
      this.controls?.remove();
      this.controls = null;
    }

    createRoundControls() {
      const restoreFocus = this.controls?.contains(document.activeElement);
      this.removeRoundControls();
      const controls = document.createElement('div');
      controls.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      const destinations = document.createElement('div');
      destinations.setAttribute('role', 'group');
      destinations.setAttribute('aria-label', 'Destinos da peça');
      controls.append(destinations);
      document.body.append(controls);
      this.controls = controls;
      this.destinations = destinations;
      this.controlTargets = [];
      const parent = this.game.canvas.parentElement;
      this.controlObserver = new ResizeObserver(() => {
        if (parent?.clientWidth && parent.clientHeight &&
            (parent.clientWidth !== this.scale.width || parent.clientHeight !== this.scale.height)) {
          this.scale.resize(parent.clientWidth, parent.clientHeight);
        }
        this.positionControls();
      });
      if (parent) this.controlObserver.observe(parent);
      this.controlObserver.observe(this.game.canvas);
      if (!this.controlsCleanupRegistered) {
        this.controlsCleanupRegistered = true;
        this.events.once('shutdown', () => {
          this.removeRoundControls();
          this.controlsCleanupRegistered = false;
        });
        this.events.once('destroy', () => this.removeRoundControls());
      }
      return restoreFocus;
    }

    addRoundControl(parent, label, x, y, width, height, activate) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:none';
      button.addEventListener('focus', () => {
        button.style.outline = '3px solid #14213f';
        button.style.boxShadow = '0 0 0 6px #fff';
      });
      button.addEventListener('blur', () => {
        button.style.outline = '';
        button.style.boxShadow = '';
      });
      button.addEventListener('click', activate);
      parent.append(button);
      this.controlTargets.push({ button, x, y, width, height });
      return button;
    }

    positionControls() {
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, width, height } of this.controlTargets) {
        Object.assign(button.style, {
          left: `${rect.left + (x - width / 2) * sx}px`,
          top: `${rect.top + (y - height / 2) * sy}px`,
          width: `${width * sx}px`,
          height: `${height * sy}px`
        });
      }
    }

    recordEvidence(ok, metadata) {
      if (this.challenge.criterion === 'shape') {
        return this.recordOutcome(ok ? 'success' : 'failure', metadata, { skillId: 'perception.shapes.match' });
      }
      return super.recordEvidence(ok, metadata);
    }

    progressKey(criterion) {
      return criterion === 'shape' ? 'round-progress:symbols:v1' : 'round-progress:v1';
    }

    saveRoundProgress(nextLevel) {
      return window.AprincarRoundSession.save(nextLevel, this.progressKey(this.criterion));
    }

    nextRound() {
      this.criteria ??= new Map();
      this.criterion ??= 'color';
      this.criteria.delete(this.criterion);
      this.openCriterion();
    }

    async switchCriterion() {
      if (this.locked || this.roundPauseOpen || this.gesture?.isDragging) return;
      const next = this.criterion === 'shape' ? 'color' : 'shape';
      const previous = this.criteria.get(next);
      this.locked = true;
      this.updateState({ inputReady: false });
      this.modeButton.setAttribute('aria-disabled', 'true');
      let progress = previous;
      try {
        if (!previous?.demo && previous?.saveAllowed !== false) {
          const stored = await window.AprincarRoundSession.restore(this.progressKey(next));
          progress = !previous || stored.level > previous.level ? stored : previous;
        }
      } catch {
        this.locked = false;
        this.modeButton.removeAttribute('aria-disabled');
        this.statusText.setText('Não foi possível recuperar a fase. Peça ajuda a um adulto.');
        this.updateState({ inputReady: true });
        return;
      }
      this.criteria.set(this.criterion, {
        level: this.level, demo: this.roundDemo, saveAllowed: this.roundSaveAllowed,
        challenge: this.challenge, attempts: this.attempts,
        failures: this.consecutiveFailures, cue: this.roundVisualCueShown
      });
      if (progress !== previous) this.criteria.delete(next);
      this.level = progress.level;
      this.roundDemo = progress.demo;
      this.roundSaveAllowed = progress.saveAllowed !== false;
      this.criterion = next;
      this.openCriterion();
      this.modeButton.focus({ preventScroll: true });
    }

    openCriterion() {
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      const previous = this.criteria.get(this.criterion);
      this.challenge = previous?.challenge ?? generateColorChallenge({
        rng, seed, level: this.level, criterion: this.criterion
      });
      this.attempts = previous?.attempts ?? 0;
      this.consecutiveFailures = previous?.failures ?? 0;
      this.roundVisualCueShown = previous?.cue ?? false;
      this.renderCriterion();
    }

    onViewportResize() {
      if (!this.challenge || !this.gesture || !this.roundGroup) return;
      const state = window.__APRINCAR_GAME_STATE__;
      const selected = this.controlTargets[0]?.button.getAttribute('aria-pressed') === 'true';
      this.gesture.destroy();
      this.tweens.killTweensOf(this.roundGroup.list);
      this.roundGroup.destroy(true);
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.renderCriterion({ state, selected });
    }

    renderCriterion(resize) {
      const focus = this.controls?.contains(document.activeElement)
        ? document.activeElement.getAttribute('aria-label') : null;
      const restoreFocus = this.createRoundControls();

      const layout = this.layout;
      const stage = layout.stage;
      const options = this.challenge.options || [];
      const shapes = this.criterion === 'shape';
      const prompt = shapes ? 'Encontre a mesma forma' : `Leve a peça até o ${this.challenge.label.toLowerCase()}`;
      this.promptText.setText(prompt);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = shapes ? '✓ Formas' : '▲ Formas';
      toggle.setAttribute('aria-label', 'Usar formas');
      toggle.setAttribute('aria-pressed', String(shapes));
      toggle.title = shapes ? 'Voltar às cores' : 'Usar formas';
      if (this.modeButton?.hasAttribute('aria-disabled') && this.locked) toggle.setAttribute('aria-disabled', 'true');
      this.modeButton = toggle;
      toggle.style.cssText = 'position:absolute;pointer-events:auto;right:10px;width:96px;height:48px;border:2px solid #a7bfea;border-radius:16px;background:#fff;color:#1745a5;font:700 15px system-ui;cursor:pointer';
      if (shapes) {
        toggle.style.background = '#1745a5';
        toggle.style.color = '#fff';
      }
      toggle.style.top = (layout.header.height + (stage.top - layout.header.height - 48) / 2) + 'px';
      toggle.addEventListener('click', () => this.switchCriterion());
      toggle.addEventListener('focus', () => { toggle.style.outline = '3px solid #14213f'; });
      toggle.addEventListener('blur', () => { toggle.style.outline = ''; });
      this.controls.append(toggle);
      if (this.gameHud) {
        const question = this.gameHud.querySelector('.aprincar-game-prompt');
        question.style.right = '116px';
        question.style.fontSize = 'clamp(16px,4vw,21px)';
      } else {
        this.promptText.setX((layout.width - 108) / 2).setWordWrapWidth(layout.width - 128);
        this.promptText.setFontSize(layout.width < 500 ? 16 : 20);
      }

      const sourceY = layout.portrait
        ? stage.top + Math.min(120, stage.height * 0.20)
        : (stage.top + stage.bottom) / 2;
      const sourceDiameter = window.AprincarLayout.clamp(
        layout.touchTarget * 1.45,
        78,
        layout.portrait ? 96 : 112
      );

      const sourceX = layout.portrait ? stage.centerX : stage.left + sourceDiameter / 2 + 8;
      const pieceContainer = this.add.container(sourceX, sourceY);
      const pieceGfx = this.add.graphics();
      const answerColor = shapes ? 0x8fa7cc : COLOR_HEX[this.challenge.answer];
      pieceGfx.fillStyle(answerColor, 0.22);
      pieceGfx.fillCircle(0, 0, sourceDiameter / 2);
      pieceGfx.lineStyle(3, answerColor, 0.9);
      pieceGfx.strokeCircle(0, 0, sourceDiameter / 2 - 4);
      if (shapes) drawShape(pieceGfx, this.challenge.answer, 0, 0, sourceDiameter * 0.24);
      else window.AprincarVectorArt.drawColorItem(pieceGfx, this.challenge.item, 0, 0, sourceDiameter * 0.74, answerColor);

      const hitZone = this.add.circle(
        0,
        0,
        sourceDiameter / 2,
        0xffffff,
        0.001
      );

      const selectionGfx = this.add.graphics();
      selectionGfx.lineStyle(4, 0x14213f, 1);
      selectionGfx.strokeCircle(0, 0, sourceDiameter / 2 + 4);
      selectionGfx.setVisible(false);
      pieceContainer.add([pieceGfx, selectionGfx, hitZone]);
      pieceContainer.setSize(sourceDiameter, sourceDiameter);
      this.roundGroup.add(pieceContainer);
      this.target(
        'source',
        sourceX,
        sourceY,
        sourceDiameter,
        sourceDiameter,
        'drag-source'
      );

      const gridTop = sourceY + sourceDiameter / 2 + 28;
      const gridBottom = stage.bottom - 12;
      const dropArea = layout.portrait ? {
        left: stage.left,
        top: gridTop,
        width: stage.width,
        height: Math.max(170, gridBottom - gridTop)
      } : {
        left: sourceX + sourceDiameter / 2 + 24,
        top: stage.top + 18,
        width: Math.max(layout.touchTarget, stage.right - sourceX - sourceDiameter / 2 - 24),
        height: Math.max(layout.touchTarget, stage.bottom - stage.top - 24)
      };
      const cols = layout.portrait && layout.width < 640 ? 2 : options.length;
      if (layout.portrait && cols > 2) dropArea.height = Math.min(dropArea.height, 280);
      const grid = window.AprincarLayout.grid(options.length, dropArea, {
        cols,
        gapX: layout.portrait ? 14 : 20,
        gapY: layout.portrait ? 18 : 14
      });

      if (options.length === 3 && cols === 2) grid.points[2].x = stage.centerX;
      let selectedPiece = false;
      const setSelected = (selected) => {
        selectedPiece = selected;
        selectionGfx.setVisible(selected);
        pieceControl.setAttribute('aria-pressed', String(selected));
      };
      const selectPiece = () => {
        if (this.locked) return;
        setSelected(!selectedPiece);
        this.statusText.setText(selectedPiece ? 'Peça selecionada. Escolha um destino.' : 'Peça desmarcada.');
        this.gameFeedback?.removeAttribute('data-result');
      };
      const pieceControl = this.addRoundControl(
        this.controls, shapes ? `Selecionar peça, ${this.challenge.label}` : 'Selecionar peça', sourceX, sourceY,
        sourceDiameter, sourceDiameter, selectPiece
      );
      setSelected(resize?.selected === true);
      pieceControl.setAttribute('aria-description', this.challenge.label);
      // Keep the source before destinations in keyboard navigation order.
      this.controls.insertBefore(pieceControl, this.destinations);
      const chooseDestination = (color, interaction) => {
        if (this.locked) return;
        if (!selectedPiece) {
          this.statusText.setText('Escolha a peça primeiro.');
          return;
        }
        setSelected(false);
        const ok = color === this.challenge.answer;
        this.submitResult(ok, { target: this.challenge.answer, selected: color, interaction });
      };

      const slots = [];
      options.forEach((color, index) => {
        const cell = grid.points[index];
        const hex = shapes ? 0x8fa7cc : COLOR_HEX[color];
        const slotWidth = window.AprincarLayout.clamp(
          cell.width * 0.78,
          layout.touchTarget,
          layout.portrait ? 132 : 150
        );
        const slotHeight = window.AprincarLayout.clamp(
          cell.height * 0.70,
          layout.touchTarget,
          layout.portrait ? 112 : 130
        );

        const slotContainer = this.add.container(cell.x, cell.y);
        const slotGfx = this.add.graphics();
        slotGfx.fillStyle(hex, 0.18);
        slotGfx.fillRoundedRect(
          -slotWidth / 2,
          -slotHeight / 2 + 10,
          slotWidth,
          slotHeight - 10,
          16
        );
        slotGfx.lineStyle(4, hex, 0.9);
        slotGfx.strokeRoundedRect(
          -slotWidth / 2,
          -slotHeight / 2 + 10,
          slotWidth,
          slotHeight - 10,
          16
        );
        slotGfx.fillStyle(hex, 0.85);
        slotGfx.fillTriangle(
          -slotWidth / 2 - 4,
          -slotHeight / 2 + 10,
          slotWidth / 2 + 4,
          -slotHeight / 2 + 10,
          0,
          -slotHeight / 2 - 18
        );

        if (shapes) drawShape(slotGfx, color, 0, 4, Math.min(slotWidth, slotHeight) * 0.23);
        slotContainer.add(slotGfx);
        slotContainer.setData('color', color);
        slotContainer.setData('width', slotWidth);
        slotContainer.setData('height', slotHeight);
        this.roundGroup.add(slotContainer);
        slotContainer.setSize(slotWidth, slotHeight);
        slotContainer.setInteractive({ useHandCursor: true });
        // A release over a destination is a tap only when the press began
        // there. Dragging the piece continues through its own gesture handler.
        const presses = new WeakMap();
        slotContainer.on('pointerdown', pointer => {
          if (!this.locked && pointer.primaryDown) presses.set(pointer, pointer.downTime);
        });
        slotContainer.on('pointerout', pointer => presses.delete(pointer));
        slotContainer.on('pointerup', pointer => {
          const pressedHere = presses.has(pointer) && presses.get(pointer) === pointer.downTime;
          presses.delete(pointer);
          if (pressedHere && !this.locked && !window.AprincarInputGestures.isCancelled(pointer) &&
              (pointer.wasTouch || pointer.button === 0)) chooseDestination(color, 'tap');
        });
        this.addRoundControl(
          this.destinations, shapes ? `Destino ${this.challenge.optionLabels[index]}` : `Destino ${index + 1}`, cell.x, cell.y,
          slotWidth, slotHeight, () => chooseDestination(color, 'accessible-control')
        ).setAttribute('aria-description', this.challenge.optionLabels[index]);

        this.target(
          color,
          cell.x,
          cell.y,
          slotWidth,
          slotHeight,
          'drop-zone'
        );
        slots.push(slotContainer);
      });

      this.gesture = window.AprincarInputGestures.attachTapOrDrag(this, pieceContainer, {
        threshold: 10,
        onTap: selectPiece,
        onDragStart: () => setSelected(false),
        onDrag: (pointer) => {
          if (this.locked) return;
          pieceContainer.x = pointer.x;
          pieceContainer.y = pointer.y;
          this.updateState({ lastGesture: 'drag' });
        },
        onDragEnd: (pointer) => {
          if (this.locked || window.AprincarInputGestures.isCancelled(pointer)) {
            this.restorePiece(pieceContainer, sourceX, sourceY);
            return;
          }

          const hit = slots.find((slot) => {
            const width = slot.getData('width');
            const height = slot.getData('height');
            return Phaser.Geom.Rectangle.Contains(
              new Phaser.Geom.Rectangle(
                slot.x - width / 2,
                slot.y - height / 2,
                width,
                height
              ),
              pieceContainer.x,
              pieceContainer.y
            );
          });

          if (!hit) {
            this.restorePiece(pieceContainer, sourceX, sourceY, true);
            this.statusText.setText(shapes ? 'Peça devolvida. Escolha uma forma.' : 'Peça devolvida. Escolha uma cor para continuar.');
            this.gameFeedback?.removeAttribute('data-result');
            this.updateState({ lastGesture: 'drop-outside' });
            return;
          }

          const selected = hit.getData('color');
          const ok = selected === this.challenge.answer;
          this.submitResult(ok, {
            target: this.challenge.answer,
            selected,
            interaction: 'drag'
          });

          if (!ok) {
            this.restorePiece(pieceContainer, sourceX, sourceY, true);
          }
        }
      });

      this.positionControls();
      if (!resize) this.statusText.setText('Toque na peça e depois no destino, ou arraste.');
      if (restoreFocus) {
        const target = resize && Array.from(this.controls.querySelectorAll('button'))
          .find(button => button.getAttribute('aria-label') === focus);
        (target || pieceControl).focus({ preventScroll: true });
      }

      window.__APRINCAR_GAME_STATE__ = {
        ...resize?.state,
        mode: 'color',
        variant: shapes ? 'symbols' : 'colors',
        familyId: 'creative',
        objective: shapes ? 'Parear formas iguais.' : window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        inputReady: !this.locked
      };
    }

    restorePiece(piece, x, y, tween = false) {
      if (tween) {
        this.tweens.add({
          targets: piece,
          x,
          y,
          duration: 260,
          ease: 'Back.easeOut'
        });
        return;
      }
      piece.x = x;
      piece.y = y;
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(ColorMatchScene));
})();
