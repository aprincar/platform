// Pintura por Cores — Livro de Colorir
(() => {
  const { C, FONT } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;

  const PALETTE = [
    { name: 'azul', color: C.blue, symbol: '●' },
    { name: 'amarelo', color: C.sun, symbol: '★' },
    { name: 'verde', color: C.leaf, symbol: '▲' },
    { name: 'coral', color: C.coral, symbol: '■' }
  ];

  // Match the published touch area even where palette ink is inset for its outline.
  function enableTarget(shape, width, height) {
    shape.setInteractive({
      useHandCursor: true,
      hitArea: new Phaser.Geom.Rectangle((shape.width - width) / 2, (shape.height - height) / 2, width, height),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains
    });
  }

  function bindTap(target, action) {
    // Phaser sends pointerup to the release target, even on touchcancel.
    // It also reuses pointers, so a press released elsewhere must not arm
    // this target for the next gesture.
    const presses = new WeakMap();
    target.on('pointerdown', (pointer) => {
      if (pointer.primaryDown) presses.set(pointer, pointer.downTime);
    });
    target.on('pointerup', (pointer) => {
      const beganHere = presses.get(pointer) === pointer.downTime;
      presses.delete(pointer);
      if (beganHere && !pointer.wasCanceled && (pointer.wasTouch || pointer.button === 0)) action();
    });
  }

  class GuidedPaintingScene extends window.AprincarBaseScene {
    createControls() {
      const focusedIndex = this.controlTargets?.findIndex(({ button }) => button === document.activeElement) ?? -1;
      this.controlObserver?.disconnect();
      this.controls?.remove();
      const controls = document.createElement('div');
      controls.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', 'Pintura por cores');
      document.body.append(controls);
      this.controls = controls;
      this.controlTargets = [];
      const canvas = this.game.canvas;
      const parent = canvas.parentElement;
      this.controlObserver = new ResizeObserver(() => {
        // WebKit can resize the iframe without notifying Phaser on a return rotation.
        const bounds = parent?.getBoundingClientRect();
        if (bounds?.width > 0 && bounds.height > 0 &&
            (Math.abs(bounds.width - this.scale.width) >= 1 || Math.abs(bounds.height - this.scale.height) >= 1)) {
          this.scale.getParentBounds();
          this.scale.refresh();
        }
        this.positionControls();
      });
      this.controlObserver.observe(canvas);
      if (parent) this.controlObserver.observe(parent);
      if (!this.cleanupRegistered) {
        this.cleanupRegistered = true;
        const cleanup = () => {
          this.controlObserver?.disconnect();
          this.controls?.remove();
          this.cleanupRegistered = false;
        };
        this.events.once('shutdown', cleanup);
      }
      return focusedIndex;
    }

    addControl(label, x, y, width, height, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:none';
      button.addEventListener('focus', () => {
        button.style.outline = '3px solid #14213f';
        button.style.boxShadow = '0 0 0 6px #fff';
      });
      button.addEventListener('blur', () => { button.style.outline = ''; button.style.boxShadow = ''; });
      button.addEventListener('click', () => { if (!this.locked) action(); });
      this.controls.append(button);
      this.controlTargets.push({ button, x, y, width, height });
      return button;
    }

    positionControls() {
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, width, height } of this.controlTargets) {
        Object.assign(button.style, {
          left: `${rect.left + (x - width / 2) * sx}px`, top: `${rect.top + (y - height / 2) * sy}px`,
          width: `${width * sx}px`, height: `${height * sy}px`
        });
      }
    }

    nextRound() {
      this.clearRound();
      this.selected = PALETTE[0];
      this.painted = {};
      this.challenge = {
        answer: 'all-regions-correct',
        difficulty: Math.min(0.75, 0.25 + this.level * 0.07)
      };
      this.renderPainting(false);
    }

    onViewportResize() {
      if (!this.challenge || !this.roundGroup) return;
      if (this.renderedLayout?.width === this.layout.width && this.renderedLayout.height === this.layout.height) return;
      // Rebuild just the drawing and hit targets. A resize is not a new attempt.
      this.roundGroup.destroy(true);
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.renderPainting(true);
    }

    renderPainting(resizing) {
      const focusedIndex = this.createControls();
      this.renderedLayout = this.layout;
      this.levelText.setText(`Fase ${this.level}`);
      this.promptText.setText('Escolha a tinta e pinte cada desenho pela pista de cor e símbolo');

      const layout = this.layout;
      const stage = layout.stage;
      const paletteHeight = layout.portrait ? 96 : 72;
      const buttonHeight = Math.max(layout.touchTarget, 58);
      const compactLandscape = layout.landscape && layout.height <= 560;
      // The shared stage has a 160px minimum. In a short iframe the footer starts earlier.
      const availableHeight = Math.max(layout.touchTarget, stage.bottom - stage.top);
      const singleRow = compactLandscape && availableHeight < 160;

      let canvasBounds;
      let paletteBounds;
      let cells;
      let checkPosition;

      if (compactLandscape) {
        const gap = 10;
        const paletteCols = singleRow && stage.width >= 540 ? PALETTE.length : 2;
        const paletteWidth = singleRow
          ? paletteCols * layout.touchTarget + (paletteCols - 1) * 8
          : Math.min(190, Math.max(150, stage.width * 0.24));
        const checkWidth = Math.min(170, Math.max(108, stage.width * 0.20));
        paletteBounds = {
          left: stage.left,
          top: stage.top,
          width: paletteWidth,
          height: availableHeight
        };
        const paletteGrid = window.AprincarLayout.grid(PALETTE.length, paletteBounds, {
          cols: paletteCols,
          gapX: 8,
          gapY: 8
        });
        cells = paletteGrid.points;
        canvasBounds = {
          left: stage.left + paletteWidth + gap,
          top: stage.top,
          width: Math.max(layout.touchTarget, stage.width - paletteWidth - checkWidth - gap * 2),
          height: availableHeight
        };
        checkPosition = {
          x: stage.right - checkWidth / 2,
          y: stage.top + availableHeight / 2,
          width: checkWidth
        };
      } else {
        const canvasTop = stage.top + paletteHeight + 10;
        const canvasBottom = stage.bottom - buttonHeight - 18;
        canvasBounds = {
          left: stage.left,
          top: canvasTop,
          width: stage.width,
          height: Math.max(layout.touchTarget * 3.2, canvasBottom - canvasTop)
        };
        paletteBounds = {
          left: stage.left,
          top: stage.top,
          width: stage.width,
          height: paletteHeight
        };
        cells = window.AprincarLayout.row(PALETTE.length, paletteBounds, {
          gap: 8,
          minWidth: layout.touchTarget,
          maxWidth: 72
        });
        checkPosition = {
          x: stage.centerX,
          y: stage.bottom - buttonHeight / 2 - 3,
          width: Math.min(stage.width * 0.72, 260)
        };
      }

      this.regionObjects = new Map();

      const paletteControls = [];
      PALETTE.forEach((entry, index) => {
        const cell = cells[index];
        const size = Math.max(layout.touchTarget, Math.min(cell.width, cell.height, 64));
        const swatch = this.add.circle(cell.x, cell.y, size / 2 - 3, entry.color)
          .setStrokeStyle(3, entry.name === this.selected.name ? 0x14213f : 0xffffff);
        enableTarget(swatch, size, size);
        const label = this.add.text(cell.x, cell.y, entry.symbol, {
          fontFamily: FONT,
          fontSize: `${Math.round(size * 0.40)}px`,
          fontStyle: 'bold',
          color: entry.name === 'amarelo' ? '#5b4200' : '#ffffff'
        }).setOrigin(0.5);
        this.roundGroup.add([swatch, label]);
        this.target(entry.name, cell.x, cell.y, size, size, 'palette-choice');
        const select = (gesture) => {
          if (this.locked) return;
          this.selected = entry;
          for (const item of paletteControls) {
            const selected = item.entry === entry;
            item.swatch.setStrokeStyle(3, selected ? 0x14213f : 0xffffff);
            item.button.setAttribute('aria-pressed', String(selected));
          }
          this.updateState({ selectedColor: entry.name, lastGesture: gesture });
        };
        const button = this.addControl(`Tinta ${entry.name}`, cell.x, cell.y, size, size, () => select('keyboard-color'));
        button.setAttribute('aria-pressed', String(entry === this.selected));
        paletteControls.push({ entry, swatch, button });
        bindTap(swatch, () => select('tap-color'));
      });

      const roundShift = (this.level - 1) % PALETTE.length;
      const requirements = [
        PALETTE[(0 + roundShift) % PALETTE.length],
        PALETTE[(1 + roundShift) % PALETTE.length],
        PALETTE[(2 + roundShift) % PALETTE.length]
      ];

      const regions = [
        { id: 'circulo', type: 'circle', x: 0.24, y: 0.42, w: 0.25, h: 0.34, target: requirements[0] },
        { id: 'quadrado', type: 'square', x: 0.72, y: 0.40, w: 0.30, h: 0.30, target: requirements[1] },
        { id: 'jardim', type: 'rect', x: 0.50, y: 0.78, w: 0.58, h: 0.20, target: requirements[2] }
      ];

      const board = this.add.graphics();
      board.fillStyle(0xffffff, 1);
      board.fillRoundedRect(canvasBounds.left, canvasBounds.top, canvasBounds.width, canvasBounds.height, 18);
      board.lineStyle(3, 0xe2e8f0, 1);
      board.strokeRoundedRect(canvasBounds.left, canvasBounds.top, canvasBounds.width, canvasBounds.height, 18);
      this.roundGroup.add(board);

      for (const [index, region] of regions.entries()) {
        const x = canvasBounds.left + (singleRow ? (index + 0.5) / regions.length : region.x) * canvasBounds.width;
        const y = canvasBounds.top + (singleRow ? 0.5 : region.y) * canvasBounds.height;
        const slotWidth = Math.max(layout.touchTarget, (singleRow ? 0.24 : region.w) * canvasBounds.width);
        const slotHeight = singleRow ? Math.max(layout.touchTarget, Math.min(slotWidth, canvasBounds.height * 0.64))
          : Math.max(layout.touchTarget, region.h * canvasBounds.height);
        // Only the garden stretches. Draw the shape, its cue and its controls
        // from the same dimensions in both orientations.
        const side = Math.min(slotWidth, slotHeight);
        const w = region.type === 'rect' ? slotWidth : side;
        const h = region.type === 'rect' ? slotHeight : side;
        let shape;
        if (region.type === 'circle') {
          shape = this.add.circle(x, y, side / 2, 0xf8fafc)
            .setStrokeStyle(4, 0x94a3b8);
        } else {
          shape = this.add.rectangle(x, y, w, h, 0xf8fafc)
            .setStrokeStyle(4, 0x94a3b8);
        }
        const fill = PALETTE.find((entry) => entry.name === this.painted[region.id]);
        if (fill) shape.setFillStyle(fill.color, 1);
        enableTarget(shape, w, h);

        const cue = this.add.circle(x, y - h / 2 + 18, 14, region.target.color)
          .setStrokeStyle(2, 0xffffff);
        const cueSymbol = this.add.text(x, y - h / 2 + 18, region.target.symbol, {
          fontFamily: FONT,
          fontSize: '12px',
          fontStyle: 'bold',
          color: region.target.name === 'amarelo' ? '#5b4200' : '#ffffff'
        }).setOrigin(0.5);

        this.roundGroup.add([shape, cue, cueSymbol]);
        this.regionObjects.set(region.id, shape);
        this.target(region.id, x, y, w, h, 'paint-region');

        const regionName = { circulo: 'círculo', quadrado: 'quadrado', jardim: 'jardim' }[region.id];
        const label = () => `Região ${regionName}, pista ${region.target.name} ${region.target.symbol}, ${this.painted[region.id] ? `pintada de ${this.painted[region.id]}` : 'não pintada'}`;
        const paint = () => {
          if (this.locked) return;
          shape.setFillStyle(this.selected.color, 1);
          this.painted[region.id] = this.selected.name;
          button.setAttribute('aria-label', label());
          this.publish(regions, canvasBounds, 'paint-region');
        };
        const button = this.addControl(label(), x, y, w, h, paint);
        bindTap(shape, paint);
      }

      const checkLabel = 'Conferir pintura';
      const check = this.addCardButton(
        checkPosition.x,
        checkPosition.y,
        checkPosition.width,
        buttonHeight,
        checkLabel,
        '__check__',
        C.sun,
        'action'
      );
      const label = this.roundGroup.getFirst('text', checkLabel);
      if (label.width > checkPosition.width - 16) {
        label.setFontSize(18).setWordWrapWidth(checkPosition.width - 16);
      }
      check.removeAllListeners('pointerup');
      const checkPainting = async () => {
        if (this.locked) return;
        const correct = regions.filter((region) => this.painted[region.id] === region.target.name).length;
        const score = correct / regions.length;
        await this.submitResult(score === 1, {
          correctRegions: correct,
          totalRegions: regions.length,
          paintedRegions: Object.keys(this.painted).length
        });
      };
      bindTap(check, checkPainting);
      this.addControl('Conferir pintura', checkPosition.x, checkPosition.y, checkPosition.width, buttonHeight, checkPainting);
      this.positionControls();
      if (focusedIndex >= 0) this.controlTargets[resizing ? focusedIndex : 0]?.button.focus({ preventScroll: true });
      this.publish(regions, canvasBounds, resizing ? undefined : 'ready');
    }

    publish(regions, canvasBounds, lastGesture) {
      const layout = this.layout;
      this.updateState({
        mode: CFG.mode,
        variant: 'guided',
        familyId: 'creative',
        objective: CFG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        painted: { ...this.painted },
        regionRequirements: regions.map((region) => ({
          id: region.id,
          color: region.target.name,
          symbol: region.target.symbol
        })),
        canvasBounds,
        selectedColor: this.selected.name,
        ...(lastGesture ? { lastGesture } : {}),
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        inputReady: !this.locked
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(GuidedPaintingScene));
})();
