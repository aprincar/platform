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
  const COLOR_ITEMS = {
    coral: 'car',
    leaf: 'leaf',
    sun: 'duck',
    violet: 'grape',
    sky: 'boat'
  };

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
      const restoreFocus = this.createRoundControls();
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateColorChallenge({ rng, seed, level: this.level });

      const layout = this.layout;
      const stage = layout.stage;
      const options = this.challenge.options || [];
      const itemType = COLOR_ITEMS[this.challenge.answer] || 'car';

      this.promptText.setText(`Leve a peça até a cor ${this.challenge.label}`);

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
      const answerColor = COLOR_HEX[this.challenge.answer] || C.blue;
      pieceGfx.fillStyle(answerColor, 0.22);
      pieceGfx.fillCircle(0, 0, sourceDiameter / 2);
      pieceGfx.lineStyle(3, answerColor, 0.9);
      pieceGfx.strokeCircle(0, 0, sourceDiameter / 2 - 4);
      window.AprincarVectorArt.drawColorItem(
        pieceGfx,
        itemType,
        0,
        0,
        sourceDiameter * 0.66
      );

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
      const cols = layout.portrait ? Math.min(2, options.length) : options.length;
      const grid = window.AprincarLayout.grid(options.length, dropArea, {
        cols,
        gapX: layout.portrait ? 14 : 20,
        gapY: layout.portrait ? 18 : 14
      });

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
        this.controls, 'Selecionar peça', sourceX, sourceY,
        sourceDiameter, sourceDiameter, selectPiece
      );
      pieceControl.setAttribute('aria-pressed', 'false');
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
        const hex = COLOR_HEX[color] || C.purple;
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
        slotContainer.setData('color', color);
        slotContainer.setData('width', slotWidth);
        slotContainer.setData('height', slotHeight);
        this.roundGroup.add(slotContainer);
        slotContainer.setSize(slotWidth, slotHeight);
        slotContainer.setInteractive({ useHandCursor: true });
        slotContainer.on('pointerup', pointer => { if (!window.AprincarInputGestures.isCancelled(pointer)) chooseDestination(color, 'tap'); });
        this.addRoundControl(
          this.destinations, `Destino ${index + 1}`, cell.x, cell.y,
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

      window.AprincarInputGestures.attachTapOrDrag(this, pieceContainer, {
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
            this.statusText.setText('Peça devolvida. Escolha uma cor para continuar.');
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
      this.statusText.setText('Toque na peça e depois no destino, ou arraste.');
      if (restoreFocus) pieceControl.focus({ preventScroll: true });

      window.__APRINCAR_GAME_STATE__ = {
        mode: 'color',
        variant: 'colors',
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
        inputReady: true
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
