// Mundo das Cores — Ateliê das Cores
(() => {
  const { C, FONT } = window.AprincarConstants;
  const COLOR_HEX = {
    violet: C.purple,
    coral: C.coral,
    sun: C.sun,
    leaf: C.leaf,
    sky: C.sky
  };
  const COLOR_ITEMS = {
    coral: 'car',
    leaf: 'leaf',
    sun: 'duck',
    violet: 'grape',
    sky: 'boat'
  };

  const SYMBOLS = {
    violet: {glyph:'●', name:'círculo'}, coral: {glyph:'▲', name:'triângulo'},
    sun: {glyph:'■', name:'quadrado'}, leaf: {glyph:'◆', name:'losango'},
    sky: {glyph:'★', name:'estrela'}
  };

  class ColorMatchScene extends window.AprincarBaseScene {
    async create() {
      this.symbolMode = false;
      const syncViewport = () => {
        if (this.mobileFirst && window.innerWidth > 0 && window.innerHeight > 0) {
          this.scale.resize(window.innerWidth, window.innerHeight);
          if (this.statusText && !this.roundPauseOpen) {
            this.layoutChrome();
            this.onViewportResize();
          }
        }
      };
      window.addEventListener('resize', syncViewport);
      const viewportObserver = new ResizeObserver(syncViewport);
      viewportObserver.observe(document.documentElement);
      this.events.once('shutdown', () => {
        window.removeEventListener('resize', syncViewport);
        viewportObserver.disconnect();
      });
      await super.create();
      this.modeStates = {};
      this.createModeToggle();
    }

    createModeToggle() {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Formas';
      button.setAttribute('aria-label', 'Usar formas');
      button.setAttribute('aria-pressed', String(this.symbolMode));
      button.style.cssText = 'pointer-events:auto;touch-action:manipulation;min-width:68px;min-height:48px;padding:4px 8px;border:2px solid #2563eb;border-radius:14px;background:#fff;color:#1745a5;font:700 14px/1 system-ui,sans-serif;cursor:pointer';
      button.addEventListener('focus', () => { button.style.outline = '3px solid #14213f'; button.style.outlineOffset = '1px'; });
      button.addEventListener('blur', () => { button.style.outline = ''; });
      button.addEventListener('click', async () => {
        if (this.locked || this.roundPauseOpen) return;
        this.locked = true;
        button.setAttribute('aria-disabled', 'true');
        this.updateState({ inputReady: false });
        const previousMode = this.symbolMode ? 'symbols' : 'colors';
        const nextMode = this.symbolMode ? 'colors' : 'symbols';
        this.modeStates[previousMode] = { level: this.level, demo: this.roundDemo, saveAllowed: this.roundSaveAllowed };
        try {
          let progress = this.modeStates[nextMode];
          if (!progress || (!progress.demo && progress.saveAllowed !== false)) {
            const stored = await window.AprincarRoundSession.restore(
              nextMode === 'symbols' ? 'round-progress:symbols:v1' : undefined
            );
            progress = progress ? { ...progress, level: Math.max(progress.level, stored.level), demo: stored.demo } : stored;
          }
          this.symbolMode = nextMode === 'symbols';
          this.level = progress.level;
          this.roundDemo = progress.demo;
          this.roundSaveAllowed = progress.saveAllowed !== false;
          button.setAttribute('aria-pressed', String(this.symbolMode));
          button.style.background = this.symbolMode ? '#dbeafe' : '#fff';
          this.locked = false;
          this.nextRound();
        } catch (error) {
          this.locked = false;
          this.statusText.setText('Não foi possível recuperar a outra brincadeira. Tente novamente.');
          this.updateState({ inputReady: true });
          console.warn('Could not restore alternate round progress', error);
        } finally {
          button.removeAttribute('aria-disabled');
        }
      });
      if (this.embeddedHud) {
        const header = this.gameHud.querySelector('.aprincar-game-progress');
        header.insertBefore(button, header.lastElementChild);
      } else {
        button.style.position = 'fixed';
        button.style.right = '8px';
        button.style.bottom = '10px';
        button.style.zIndex = '6';
        document.body.append(button);
        this.positionStandaloneStatus();
      }
      this.modeButton = button;
      const cleanup = () => button.remove();
      this.events.once('shutdown', cleanup);
      this.events.once('destroy', cleanup);
    }

    positionStandaloneStatus() {
      if (this.embeddedHud || !this.mobileFirst) return;
      const left = 55, right = 85;
      this.statusText.setPosition(left + Math.max(0, this.layout.width - left - right) / 2, this.layout.height - (this.layout.portrait && this.layout.width <= 430 ? 60 : 34))
        .setWordWrapWidth(Math.max(100, this.layout.width - left - right));
    }

    saveRoundProgress(nextLevel) {
      return window.AprincarRoundSession.save(nextLevel, this.symbolMode ? 'round-progress:symbols:v1' : undefined);
    }

    async recordEvidence(ok, metadata = {}) {
      if (!this.symbolMode) return super.recordEvidence(ok, metadata);
      const values = { ...metadata, target: SYMBOLS[metadata.target]?.glyph, selected: SYMBOLS[metadata.selected]?.glyph };
      return this.recordOutcome(ok ? 'success' : 'failure', values, { skillId: 'logic.classification.one-attribute' });
    }

    async submitResult(ok, metadata = {}, options = {}) {
      if (this.locked) return false;
      if (this.modeButton) this.modeButton.disabled = true;
      try { return await super.submitResult(ok, metadata, options); }
      finally { if (this.modeButton && !this.locked) this.modeButton.disabled = false; }
    }

    removeRoundControls() {
      this.controlObserver?.disconnect();
      this.controls?.remove();
      this.controls = null;
    }

    createRoundControls() {
      const restoreFocus = this.controls?.contains(document.activeElement)
        ? document.activeElement.getAttribute('aria-label') : null;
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
      this.controlObserver = new ResizeObserver(() => this.positionControls());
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

    nextRound() {
      if (this.modeButton) this.modeButton.disabled = false;
      this.positionStandaloneStatus();
      this.colorGesture?.destroy();
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateColorChallenge({ rng, seed, level: this.level });
      this.selectedPiece = false;
      this.renderRound();
    }

    onViewportResize() {
      if (!this.challenge || !this.roundGroup) return;
      const previous = window.__APRINCAR_GAME_STATE__;
      if (previous?.viewport?.width === this.layout.width && previous?.viewport?.height === this.layout.height) return;
      const wasDown = this.colorGesture?.isDown;
      this.colorGesture?.destroy();
      this.roundGroup.destroy(true);
      if (wasDown) {
        this.input.resetPointers();
        for (const pointer of this.input.manager.pointers) this.input.setDragState(pointer, 0);
        this.selectedPiece = false;
      }
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.positionStandaloneStatus();
      this.renderRound(previous);
    }

    renderRound(previous = {}) {
      const restoreFocus = this.createRoundControls();

      const layout = this.layout;
      const stage = layout.stage;
      const options = this.challenge.options || [];
      const itemType = COLOR_ITEMS[this.challenge.answer] || 'car';

      this.promptText.setText(this.symbolMode ? 'Leve a peça até o símbolo igual' : `Leve a peça até a cor ${this.challenge.label}`);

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
      const answerColor = this.symbolMode ? 0x254371 : (COLOR_HEX[this.challenge.answer] || C.blue);
      pieceGfx.fillStyle(answerColor, 0.22);
      pieceGfx.fillCircle(0, 0, sourceDiameter / 2);
      pieceGfx.lineStyle(3, answerColor, 0.9);
      pieceGfx.strokeCircle(0, 0, sourceDiameter / 2 - 4);
      if (!this.symbolMode) {
        window.AprincarVectorArt.drawColorItem(pieceGfx, itemType, 0, 0, sourceDiameter * 0.66);
      }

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
      if (this.symbolMode) {
        const mark = this.add.text(0, 0, SYMBOLS[this.challenge.answer].glyph, {
          fontFamily: FONT, fontSize: `${Math.round(sourceDiameter * 0.48)}px`, color: '#14213f'
        }).setOrigin(0.5);
        pieceContainer.add(mark);
      }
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
      const cols = layout.portrait ? Math.min(2, options.length) : options.length;
      const grid = window.AprincarLayout.grid(options.length, dropArea, {
        cols,
        gapX: layout.portrait ? 14 : 20,
        gapY: layout.portrait ? 18 : 14
      });

      let selectedPiece = Boolean(this.selectedPiece);
      const setSelected = (selected) => {
        selectedPiece = selected;
        this.selectedPiece = selected;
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
        this.controls, this.symbolMode ? `Selecionar peça, ${SYMBOLS[this.challenge.answer].name}` : 'Selecionar peça', sourceX, sourceY,
        sourceDiameter, sourceDiameter, selectPiece
      );
      pieceControl.setAttribute('aria-pressed', String(selectedPiece));
      selectionGfx.setVisible(selectedPiece);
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
        const hex = this.symbolMode ? 0x254371 : (COLOR_HEX[color] || C.purple);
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

        slotContainer.add(slotGfx);
        if (this.symbolMode) {
          slotContainer.add(this.add.text(0, 4, SYMBOLS[color].glyph, {
            fontFamily: FONT, fontSize: `${Math.round(Math.min(slotWidth, slotHeight) * 0.45)}px`, color: '#14213f'
          }).setOrigin(0.5));
        }
        slotContainer.setData('color', color);
        slotContainer.setData('width', slotWidth);
        slotContainer.setData('height', slotHeight);
        this.roundGroup.add(slotContainer);
        slotContainer.setSize(slotWidth, slotHeight);
        slotContainer.setInteractive({ useHandCursor: true });
        let destinationPointer = null;
        slotContainer.on('pointerdown', pointer => { destinationPointer = pointer.id; });
        slotContainer.on('pointerup', pointer => {
          const valid = destinationPointer === pointer.id && !pointer.wasCanceled;
          destinationPointer = null;
          if (valid) chooseDestination(color, 'tap');
        });
        slotContainer.on('pointerout', pointer => {
          if (destinationPointer === pointer.id) destinationPointer = null;
        });
        this.addRoundControl(
          this.destinations, this.symbolMode ? `Destino ${SYMBOLS[color].name}` : `Destino ${index + 1}`, cell.x, cell.y,
          slotWidth, slotHeight, () => chooseDestination(color, 'accessible-control')
        );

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

      this.colorGesture = window.AprincarInputGestures.attachTapOrDrag(this, pieceContainer, {
        threshold: 10,
        onTap: (pointer) => { if (!pointer.wasCanceled) selectPiece(); },
        onDragStart: () => setSelected(false),
        onDrag: (pointer) => {
          if (this.locked) return;
          pieceContainer.x = pointer.x;
          pieceContainer.y = pointer.y;
          this.updateState({ lastGesture: 'drag' });
        },
        onDragEnd: (pointer) => {
          if (pointer.wasCanceled) {
            setSelected(false);
            this.restorePiece(pieceContainer, sourceX, sourceY);
            this.statusText.setText('Peça devolvida.');
            return;
          }
          if (this.locked) {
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
            this.statusText.setText(this.symbolMode ? 'Peça devolvida. Escolha uma forma para continuar.' : 'Peça devolvida. Escolha uma cor para continuar.');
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
      if (!previous.viewport) this.statusText.setText('Toque na peça e depois no destino, ou arraste.');
      if (restoreFocus) {
        const target = previous.viewport && [...this.controls.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === restoreFocus);
        (target || pieceControl).focus({ preventScroll: true });
      }

      window.__APRINCAR_GAME_STATE__ = {
        ...previous,
        mode: 'color',
        variant: this.symbolMode ? 'symbols' : 'colors',
        familyId: 'creative',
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
        inputReady: previous.inputReady ?? true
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
