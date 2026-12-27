// Pintura por Cores — Livro de Colorir
(() => {
  const { C, FONT } = window.AprincarConstants;
  const CFG = window.APRINCAR_GAME_CONFIG;

  // Deeper green and coral keep white symbols legible even on the small cue.
  const PALETTE = [
    { name: 'azul', color: C.blue, symbol: '●', shape: 'círculo' },
    { name: 'amarelo', color: C.sun, symbol: '★', shape: 'estrela' },
    { name: 'verde', color: 0x047857, symbol: '▲', shape: 'triângulo' },
    { name: 'coral', color: 0xcf3345, symbol: '■', shape: 'quadrado' }
  ];
  const SYMBOLS = PALETTE.map(({ shape, symbol }) => ({ name: symbol, symbol, shape, color: 0x334155 }));
  const REGION_SETS = [
    [['circulo', 'círculo', 'circle'], ['quadrado', 'quadrado', 'square'], ['jardim', 'jardim', 'rect']],
    [['janela', 'janela', 'square'], ['lua', 'lua', 'circle'], ['lago', 'lago', 'ellipse']],
    [['selo', 'selo', 'square'], ['medalha', 'medalha', 'circle'], ['faixa', 'faixa', 'rect']]
  ];

  function paintingChallenge(level) {
    const symbolOnly = level % 3 === 0;
    const palette = symbolOnly ? SYMBOLS : PALETTE;
    const pictures = REGION_SETS[(level - 1) % REGION_SETS.length];
    const regions = [
      { x: 0.24, y: 0.42, w: 0.25, h: 0.34 },
      { x: 0.72, y: 0.40, w: 0.30, h: 0.30 },
      { x: 0.50, y: 0.78, w: 0.58, h: 0.20 }
    ].map((slot, index) => {
      const [id, name, type] = pictures[index];
      return { ...slot, id, name, type, target: palette[(index + level - 1) % palette.length] };
    });
    return { symbolOnly, palette, regions };
  }

  function ink(entry) {
    return entry.name === 'amarelo' ? '#5b4200' : '#ffffff';
  }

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
      this.painting = paintingChallenge(this.level);
      this.selected = this.painting.palette[0];
      this.painted = {};
      this.needsReview = new Set();
      this.challenge = {
        criterion: this.painting.symbolOnly ? 'symbol' : 'color-with-symbol',
        answer: 'all-regions-correct',
        difficulty: Math.min(0.75, 0.25 + this.level * 0.07)
      };
      window.__APRINCAR_GAME_STATE__ = {};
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
      const { symbolOnly, palette, regions } = this.painting;
      this.promptText.setText(symbolOnly
        ? 'Escolha o símbolo igual ao da pista e marque o desenho'
        : 'Escolha a tinta e pinte cada desenho pela pista de cor e símbolo');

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
        const paletteCols = singleRow && stage.width >= 540 ? palette.length : 2;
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
        const paletteGrid = window.AprincarLayout.grid(palette.length, paletteBounds, {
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
        cells = window.AprincarLayout.row(palette.length, paletteBounds, {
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
      palette.forEach((entry, index) => {
        const cell = cells[index];
        const size = Math.max(layout.touchTarget, Math.min(cell.width, cell.height, 64));
        const swatch = this.add.circle(cell.x, cell.y, size / 2 - 3, symbolOnly ? 0xe2e8f0 : entry.color)
          .setStrokeStyle(3, entry.name === this.selected.name ? 0x14213f : 0xffffff);
        enableTarget(swatch, size, size);
        const label = this.add.text(cell.x, cell.y, entry.symbol, {
          fontFamily: FONT,
          fontSize: `${Math.round(size * 0.40)}px`,
          fontStyle: 'bold',
          color: symbolOnly ? C.ink : ink(entry)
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
          this.updateState({ ...(symbolOnly ? { selectedSymbol: entry.name } : { selectedColor: entry.name }), lastGesture: gesture });
        };
        const title = symbolOnly ? `Símbolo ${entry.shape}` : `Tinta ${entry.name}`;
        const button = this.addControl(title, cell.x, cell.y, size, size, () => select(symbolOnly ? 'keyboard-symbol' : 'keyboard-color'));
        button.setAttribute('aria-pressed', String(entry === this.selected));
        paletteControls.push({ entry, swatch, button });
        bindTap(swatch, () => select(symbolOnly ? 'tap-symbol' : 'tap-color'));
      });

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
        const side = Math.min(slotWidth, slotHeight);
        const stretch = region.type === 'rect' || region.type === 'ellipse';
        const w = stretch ? slotWidth : side;
        const h = stretch ? slotHeight : side;
        let shape;
        if (region.type === 'circle') {
          shape = this.add.circle(x, y, side / 2, 0xf8fafc);
        } else if (region.type === 'ellipse') {
          shape = this.add.ellipse(x, y, w, h, 0xf8fafc);
        } else {
          shape = this.add.rectangle(x, y, w, h, 0xf8fafc);
        }
        enableTarget(shape, w, h);
        const cueRadius = window.AprincarLayout.clamp(Math.floor(side * 0.18), symbolOnly ? 12 : 14, 24);
        const cueY = y - h / 2 + cueRadius + (symbolOnly ? 3 : 4);
        const cue = this.add.circle(x, cueY, cueRadius, region.target.color)
          .setStrokeStyle(2, 0xffffff);
        const cueSymbol = this.add.text(x, cueY, region.target.symbol, {
          fontFamily: FONT, fontSize: `${Math.max(16, Math.floor(cueRadius * 1.15))}px`, fontStyle: 'bold', color: ink(region.target)
        }).setOrigin(0.5);
        const stamp = this.add.text(x, y + Math.min(h / 2 - 13, h * 0.15 + 6), '', {
          fontFamily: FONT, fontSize: `${window.AprincarLayout.clamp(Math.floor(side * 0.30), 19, 42)}px`, fontStyle: 'bold', color: C.ink
        }).setOrigin(0.5);
        const markerRadius = window.AprincarLayout.clamp(Math.floor(side * 0.13), 10, 16);
        const markX = x + w / 2 - markerRadius + 4;
        const markY = y + (symbolOnly ? 0 : 6);
        const mark = this.add.circle(markX, markY, markerRadius, 0xfffbeb).setStrokeStyle(2, 0x92400e);
        const question = this.add.text(markX, markY, '?', {
          fontFamily: FONT, fontSize: `${Math.floor(markerRadius * 1.6)}px`, fontStyle: 'bold', color: '#78350f'
        }).setOrigin(0.5);
        this.roundGroup.add([shape, cue, cueSymbol, stamp, mark, question]);
        this.target(region.id, x, y, w, h, 'paint-region');
        const paint = () => {
          if (this.locked) return;
          this.painted[region.id] = this.selected.name;
          this.needsReview.delete(region.id);
          refresh();
          this.publish(regions, canvasBounds, 'paint-region');
        };
        const button = this.addControl(region.name, x, y, w, h, paint);
        const refresh = () => {
          const fill = palette.find(entry => entry.name === this.painted[region.id]);
          const flagged = this.needsReview.has(region.id);
          shape.setFillStyle(fill ? (symbolOnly ? 0xe2e8f0 : fill.color) : 0xf8fafc, 1);
          shape.setStrokeStyle(4, flagged ? 0x92400e : 0x8291a6);
          stamp.setText(symbolOnly && fill ? fill.symbol : '');
          mark.setVisible(flagged);
          question.setVisible(flagged);
          const hint = symbolOnly ? region.target.shape : `${region.target.name} ${region.target.symbol}`;
          const painted = symbolOnly
            ? (fill ? `marcada com ${fill.shape}` : 'não marcada')
            : (fill ? `pintada de ${fill.name}` : 'não pintada');
          button.setAttribute('aria-label', `Região ${region.name}, pista ${hint}, ${painted}${flagged ? ', confira esta região' : ''}`);
        };
        this.regionObjects.set(region.id, refresh);
        refresh();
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
        const incorrect = regions.filter(region => this.painted[region.id] !== region.target.name);
        const confirmed = await this.submitResult(incorrect.length === 0, {
          correctRegions: regions.length - incorrect.length,
          totalRegions: regions.length,
          paintedRegions: Object.keys(this.painted).length
        });
        if (confirmed && incorrect.length) {
          this.roundVisualCueShown = true;
          this.needsReview = new Set(incorrect.map(region => region.id));
          for (const refresh of this.regionObjects.values()) refresh();
        }
      };
      bindTap(check, checkPainting);
      this.addControl('Conferir pintura', checkPosition.x, checkPosition.y, checkPosition.width, buttonHeight, checkPainting);
      this.positionControls();
      if (focusedIndex >= 0) this.controlTargets[resizing ? focusedIndex : 0]?.button.focus({ preventScroll: true });
      this.publish(regions, canvasBounds, resizing ? undefined : 'ready');
    }

    recordEvidence(ok, metadata) {
      // Paired symbols help match colors, so success cannot prove independent color recognition.
      const options = this.painting.symbolOnly
        ? { skillId: 'perception.shapes.match' }
        : { skillId: CFG.skillId, independent: false, assistance: this.roundVisualCueShown ? 'visual-cue' : 'guided' };
      return this.recordOutcome(ok ? 'success' : 'failure', metadata, options);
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
          ...(this.painting.symbolOnly ? {} : { color: region.target.name }),
          symbol: region.target.symbol
        })),
        canvasBounds,
        ...(this.painting.symbolOnly ? { selectedSymbol: this.selected.name } : { selectedColor: this.selected.name }),
        attempts: this.attempts,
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
