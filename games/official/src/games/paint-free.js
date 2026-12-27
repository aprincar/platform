// Pintura Livre — Estúdio de Pintura
(() => {
  const { C } = window.AprincarConstants;
  const PAINT_COLORS = [C.blue, C.coral, C.leaf, C.sun, C.purple, C.orange, 0x14213f];
  const COLOR_NAMES = ['azul', 'coral', 'verde', 'amarela', 'roxa', 'laranja', 'escura'];

  class PaintFreeScene extends window.AprincarBaseScene {
    removePaintControls() {
      this.paintControlObserver?.disconnect();
      this.paintControls?.remove();
      this.paintControls = null;
    }

    createPaintControls() {
      const focusName = this.paintControls?.contains(document.activeElement)
        ? document.activeElement.getAttribute('aria-label') : null;
      this.removePaintControls();
      const controls = document.createElement('div');
      controls.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      const help = document.createElement('span');
      help.id = 'paint-keyboard-help';
      help.textContent = 'Use as setas para mover. Pressione espaço para começar e terminar um traço.';
      help.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      const live = document.createElement('span');
      if (!this.embeddedHud) {
        live.setAttribute('role', 'status');
        live.setAttribute('aria-live', 'polite');
      }
      live.style.cssText = help.style.cssText;
      controls.append(help, live);
      document.body.append(controls);
      this.paintControls = controls;
      this.paintAnnouncements = live;
      this.paintControlTargets = [];
      this.paintControlObserver = new ResizeObserver(() => this.positionPaintControls());
      this.paintControlObserver.observe(this.game.canvas);
      if (!this.paintCleanupRegistered) {
        this.paintCleanupRegistered = true;
        this.events.once('shutdown', () => {
          this.removePaintControls();
          this.paintCleanupRegistered = false;
        });
        this.events.once('destroy', () => this.removePaintControls());
      }
      return focusName;
    }

    addPaintControl(label, x, y, width, height, activate) {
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
      if (activate) button.addEventListener('click', activate);
      this.paintControls.append(button);
      this.paintControlTargets.push({ button, x, y, width, height });
      return button;
    }

    positionPaintControls() {
      if (!this.paintControlTargets) return;
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, width, height } of this.paintControlTargets) {
        Object.assign(button.style, {
          left: `${rect.left + (x - width / 2) * sx}px`,
          top: `${rect.top + (y - height / 2) * sy}px`,
          width: `${width * sx}px`, height: `${height * sy}px`
        });
      }
    }

    announcePaint(message) {
      this.statusText.setText(message);
      if (!this.embeddedHud && this.paintAnnouncements) this.paintAnnouncements.textContent = message;
    }

    paintSizeExceeded() {
      return new TextEncoder().encode(JSON.stringify({ strokes: this.paintStrokes, savedAt: new Date().toISOString() })).length > 30000;
    }

    drawKeyboardCursor(visible) {
      if (!this.paintKeyboardCursor || !this.paintBounds) return;
      this.paintKeyboardCursor.clear();
      if (!visible) return;
      const x = this.paintBounds.left + this.paintKeyboardPoint.x * this.paintBounds.width;
      const y = this.paintBounds.top + this.paintKeyboardPoint.y * this.paintBounds.height;
      this.paintKeyboardCursor.lineStyle(5, 0xffffff, 1);
      this.paintKeyboardCursor.strokeCircle(x, y, 11);
      this.paintKeyboardCursor.lineStyle(2, 0x14213f, 1);
      this.paintKeyboardCursor.strokeCircle(x, y, 11);
      this.paintKeyboardCursor.lineBetween(x - 5, y, x + 5, y);
      this.paintKeyboardCursor.lineBetween(x, y - 5, x, y + 5);
    }

    finishKeyboardStroke() {
      if (!this.paintKeyboardStroke) return;
      if (this.paintKeyboardStroke.points.length === 1) {
        this.paintKeyboardStroke.points.push({ ...this.paintKeyboardStroke.points[0] });
        if (this.paintSizeExceeded()) {
          this.paintStrokes.pop();
          this.updateState({ paintStrokeCount: this.paintStrokes.length });
          this.announcePaint('O desenho está cheio. Guarde para preservar sua pintura.');
        }
      }
      this.paintKeyboardStroke = null;
      this.paintAreaControl?.setAttribute('aria-pressed', 'false');
      this.redrawPaint();
    }

    handlePaintKey(event) {
      if (this.locked || this.paintActiveStroke || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Escape') {
        this.finishKeyboardStroke();
        this.announcePaint('Traço terminado.');
        return;
      }
      if (event.key === ' ' || event.key === 'Enter') {
        if (event.repeat) return;
        if (this.paintKeyboardStroke) {
          this.finishKeyboardStroke();
          this.announcePaint('Traço terminado.');
        } else {
          const stroke = { color: this.selectedColor, width: this.brushSize / this.paintBounds.width,
            normalizedWidth: true, points: [{ ...this.paintKeyboardPoint }] };
          this.paintStrokes.push(stroke);
          if (this.paintSizeExceeded()) {
            this.paintStrokes.pop();
            this.announcePaint('O desenho está cheio. Guarde para preservar sua pintura.');
            return;
          }
          this.paintKeyboardStroke = stroke;
          this.paintAreaControl?.setAttribute('aria-pressed', 'true');
          this.paintDirty = true;
          this.confirmDelete = false;
          this.confirmNew = false;
          this.updateState({ paintStrokeCount: this.paintStrokes.length, paintSaved: false, lastGesture: 'keyboard-draw' });
          this.announcePaint('Setas desenham. Espaço termina.');
        }
        return;
      }
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      const previous = this.paintKeyboardPoint;
      const point = { x: Math.max(0.02, Math.min(0.98, Math.round((previous.x + delta[0] * 0.04) * 10000) / 10000)),
        y: Math.max(0.02, Math.min(0.98, Math.round((previous.y + delta[1] * 0.04) * 10000) / 10000)) };
      if (point.x === previous.x && point.y === previous.y) return;
      if (this.paintKeyboardStroke) {
        this.paintKeyboardStroke.points.push(point);
        if (this.paintSizeExceeded()) {
          this.paintKeyboardStroke.points.pop();
          this.announcePaint('O desenho está cheio. Guarde para preservar sua pintura.');
          this.finishKeyboardStroke();
          return;
        }
        this.redrawPaint();
      }
      this.paintKeyboardPoint = point;
      this.drawKeyboardCursor(true);
    }
    async create() {
      this.locked = true;
      await super.create();
      try {
        let index = await aprincar.storage.get('paint:index');
        const legacy = await aprincar.storage.get('paint:last');
        if (index != null && (!Array.isArray(index.ids) || index.ids.some(id => typeof id !== 'string'))) {
          throw new Error('Invalid drawing index');
        }
        // Resume an interrupted deletion before exposing the gallery again.
        if (index?.pendingDelete != null) {
          if (typeof index.pendingDelete !== 'string' || !index.ids.includes(index.pendingDelete)) {
            throw new Error('Invalid pending deletion');
          }
          await aprincar.storage.remove(`paint:${index.pendingDelete}`);
          index = { version: 1, ids: index.ids.filter(id => id !== index.pendingDelete) };
          await aprincar.storage.set('paint:index', index);
        }
        this.paintIds = index?.ids ?? [];
        // Legacy drawings are kept under their original key until explicitly deleted.
        if (legacy && !Array.isArray(index?.ids)) this.paintIds.unshift('last');
        this.paintId = this.paintIds.at(-1) ?? null;
        const saved = this.paintId === 'last' ? legacy : this.paintId ? await aprincar.storage.get(`paint:${this.paintId}`) : null;
        if (this.paintId && !saved) throw new Error('Drawing missing from storage');
        this.loadPainting(saved);
        this.onViewportResize();
      } catch (error) {
        this.statusText.setText('Não foi possível recuperar o desenho.');
        console.warn('Could not restore drawing', error);
        this.updateState({ inputReady: false });
        return;
      }
      this.locked = false;
      this.updateState({ inputReady: true });
    }

    loadPainting(saved) {
      if (saved && (!Array.isArray(saved.strokes) || saved.strokes.some(stroke => {
        const points = Array.isArray(stroke) ? stroke : stroke?.points;
        return !Array.isArray(points) || points.some(point => !Number.isFinite(point?.x) || !Number.isFinite(point?.y));
      }))) throw new Error('Invalid drawing data');
      this.paintStrokes = (saved?.strokes ?? []).map(stroke => {
        if (Array.isArray(stroke)) return { color: C.blue, width: 10, points: stroke };
        const color = typeof stroke.color === 'string' && /^#[0-9a-f]{6}$/i.test(stroke.color)
          ? parseInt(stroke.color.slice(1), 16) : (stroke.color ?? C.blue);
        const width = stroke.width ?? 10;
        if (!Number.isFinite(color) || !Number.isFinite(width) || width <= 0) throw new Error('Invalid brush');
        return { ...stroke, color, width };
      });
      this.paintAspect = Number.isFinite(saved?.aspect) && saved.aspect > 0 ? saved.aspect : null;
      this.paintDirty = false;
      this.confirmDelete = false;
      this.confirmNew = false;
    }

    onViewportResize() {
      if (!this.paintStrokes || !this.paintGraphics) return;
      // A pointer may still be down when the drawing surface moves. Its
      // partial stroke belongs to the old coordinate system and is cancelled.
      this.cancelPaintPointer();
      this.paintActionPointer = null;
      this.nextRound();
      this.redrawPaint();
      this.updateState({ paintStrokeCount: this.paintStrokes.length, paintId: this.paintId });
    }

    cancelPaintPointer() {
      if (!this.paintActiveStroke) return;
      this.paintStrokes = this.paintStrokes.filter(stroke => stroke !== this.paintActiveStroke);
      this.paintDirty = this.paintDirtyBeforePointer;
      this.confirmDelete = this.paintConfirmDeleteBeforePointer;
      this.confirmNew = this.paintConfirmNewBeforePointer;
      this.paintActiveStroke = null;
      this.paintActivePointerId = null;
      this.redrawPaint();
      this.updateState({ paintStrokeCount: this.paintStrokes.length, paintSaved: this.paintSavedBeforePointer });
    }

    redrawPaint() {
      if (!this.paintGraphics || !this.paintBounds) return;
      this.paintGraphics.clear();
      const bounds = this.paintBounds;
      for (const stroke of this.paintStrokes) {
        const points = stroke.points;
        this.paintGraphics.lineStyle(stroke.normalizedWidth ? stroke.width * bounds.width : stroke.width, stroke.color, stroke.color === 0xffffff ? 1 : 0.95);
        for (let i = 1; i < points.length; i++) {
          if (points[i - 1].x === points[i].x && points[i - 1].y === points[i].y) {
            this.paintGraphics.fillStyle(stroke.color, stroke.color === 0xffffff ? 1 : 0.95);
            this.paintGraphics.fillCircle(bounds.left + points[i].x * bounds.width, bounds.top + points[i].y * bounds.height,
              (stroke.normalizedWidth ? stroke.width * bounds.width : stroke.width) / 2);
            continue;
          }
          this.paintGraphics.lineBetween(
            bounds.left + points[i - 1].x * bounds.width, bounds.top + points[i - 1].y * bounds.height,
            bounds.left + points[i].x * bounds.width, bounds.top + points[i].y * bounds.height
          );
        }
      }
    }

    async browsePainting(direction) {
      if (this.locked) return;
      if (this.paintDirty) {
        this.statusText.setText('Guarde o desenho antes de trocar.');
        return;
      }
      const position = this.paintIds.indexOf(this.paintId);
      const next = position < 0
        ? (direction < 0 ? this.paintIds.length - 1 : 0)
        : Math.max(0, Math.min(this.paintIds.length - 1, position + direction));
      if (!this.paintIds.length || next === position) return;
      this.locked = true;
      try {
        const id = this.paintIds[next];
        const saved = await aprincar.storage.get(`paint:${id}`);
        if (!saved || !Array.isArray(saved.strokes)) throw new Error('Drawing not available');
        this.paintId = id;
        this.selectedColor = C.blue;
        this.loadPainting(saved);
        this.onViewportResize();
        this.statusText.setText(`Desenho ${next + 1} de ${this.paintIds.length}.`);
      } catch (error) {
        this.statusText.setText('Não foi possível abrir o desenho.');
        console.warn('Could not open drawing', error);
      } finally {
        this.locked = false;
        this.updateState({ inputReady: true });
      }
    }

    nextRound() {
      this.finishKeyboardStroke();
      const restoreFocus = this.createPaintControls();
      this.clearRound();
      this.levelText.setText('Estúdio Livre');
      this.promptText.setText('Crie do seu jeito — solte a imaginação!');

      const layout = this.layout;
      const stage = layout.stage;
      this.selectedColor = this.selectedColor ?? C.blue;
      this.brushSize = layout.portrait ? 10 : 12;
      this.paintStrokes = this.paintStrokes || [];

      const buttonHeight = Math.max(layout.touchTarget, 52);
      const compactLandscape = layout.landscape && layout.height <= 560;

      let paletteBounds;
      let paletteCols;
      let drawingBounds;
      let actionBounds;

      if (compactLandscape) {
        const gap = 10;
        const usableHeight = Math.max(1, stage.bottom - stage.top);
        const paletteWidth = window.AprincarLayout.clamp(
          stage.width * 0.30,
          220,
          250
        );
        const actionWidth = compactLandscape ? 150 : 180;

        paletteBounds = {
          left: stage.left,
          top: stage.top,
          width: paletteWidth,
          height: usableHeight
        };
        paletteCols = 4;

        drawingBounds = {
          left: paletteBounds.left + paletteBounds.width + gap,
          top: stage.top,
          width: Math.max(
            1,
            stage.width - paletteWidth - actionWidth - gap * 2
          ),
          height: usableHeight
        };

        actionBounds = { left: stage.right - actionWidth, top: stage.top, width: actionWidth, height: usableHeight };
      } else {
        const paletteHeight = layout.portrait ? Math.max(118, layout.touchTarget * 2 + 8) : 82;
        paletteBounds = {
          left: stage.left,
          top: stage.top + 4,
          width: stage.width,
          height: paletteHeight
        };
        paletteCols = layout.portrait ? 4 : 8;

        const canvasTop = paletteBounds.top + paletteBounds.height + 10;
        const canvasBottom = stage.bottom - buttonHeight - 18;
        drawingBounds = {
          left: stage.left,
          top: canvasTop,
          width: stage.width,
          height: Math.max(
            1,
            canvasBottom - canvasTop
          )
        };

        actionBounds = { left: stage.left, top: stage.bottom - buttonHeight, width: stage.width, height: buttonHeight };
      }

      // A drawing has its own aspect ratio. Letterbox it on rotation rather than
      // stretching the stored geometry into a different shape.
      this.paintAspect = this.paintAspect || drawingBounds.width / drawingBounds.height;
      const fitWidth = Math.min(drawingBounds.width, drawingBounds.height * this.paintAspect);
      const fitHeight = fitWidth / this.paintAspect;
      drawingBounds = { left: drawingBounds.left + (drawingBounds.width - fitWidth) / 2,
        top: drawingBounds.top + (drawingBounds.height - fitHeight) / 2, width: fitWidth, height: fitHeight };

      const paletteGrid = window.AprincarLayout.grid(
        PAINT_COLORS.length + 1,
        paletteBounds,
        {
          cols: paletteCols,
          gapX: compactLandscape ? 2 : layout.portrait ? 8 : 12,
          gapY: compactLandscape ? 0 : 8
        }
      );

      const paletteControls = [];
      let eraserSelection;
      const bindPaintTap = (target, activate) => {
        target.on('pointerdown', pointer => {
          if (!this.locked && !this.paintActiveStroke && !this.paintActionPointer)
            this.paintActionPointer = { id: pointer.id, target };
        });
        target.on('pointerup', pointer => {
          if (this.paintActionPointer?.id !== pointer.id || this.paintActionPointer.target !== target) return;
          this.paintActionPointer = null;
          if (!pointer.wasCanceled && !this.locked && !this.paintActiveStroke) activate();
        });
      };
      const updatePaletteControls = () => {
        for (const { button, color, swatch } of paletteControls) {
          const selected = this.selectedColor === color;
          button.setAttribute('aria-pressed', String(selected));
          if (swatch) swatch.setStrokeStyle(selected ? 4 : color === 0x14213f ? 2 : 0, selected ? 0x14213f : 0xffffff);
        }
        eraserSelection?.setVisible(this.selectedColor === 0xffffff);
      };
      PAINT_COLORS.forEach((color, index) => {
        const cell = paletteGrid.points[index];
        const size = Math.max(
          layout.touchTarget,
          Math.min(cell.width, cell.height, 58)
        );
        const swatch = this.add
          .circle(cell.x, cell.y, size / 2 - 4, color)
          .setStrokeStyle(index === PAINT_COLORS.length - 1 ? 2 : 0, 0xffffff)
          .setInteractive({ useHandCursor: true });

        const hit = this.add
          .circle(cell.x, cell.y, size / 2, 0xffffff, 0.001)
          .setInteractive({ useHandCursor: true });

        this.roundGroup.add([swatch, hit]);
        this.target(`color-${index}`, cell.x, cell.y, size, size, 'palette-choice');

        const selectColor = () => {
          if (this.locked || this.paintActiveStroke) return;
          this.finishKeyboardStroke();
          this.selectedColor = color;
          updatePaletteControls();
          if (window.AprincarAudio) window.AprincarAudio.click();
          this.tweens.add({
            targets: swatch,
            scale: 1.22,
            duration: 100,
            yoyo: true
          });
          this.updateState({ selectedColor: color, lastGesture: 'tap-color' });
        };
        bindPaintTap(hit, selectColor);
        const button = this.addPaintControl(`Tinta ${COLOR_NAMES[index]}`, cell.x, cell.y, size, size, selectColor);
        paletteControls.push({ button, color, swatch });
      });

      const eraserCell = paletteGrid.points[PAINT_COLORS.length];
      const eraser = this.addCardButton(eraserCell.x, eraserCell.y,
        Math.max(layout.touchTarget, Math.min(eraserCell.width, 80)), layout.touchTarget,
        'Borracha', 'Borracha', C.white, 'action');
      this.roundGroup.list.at(-1)?.setFontSize(12);
      eraser.removeAllListeners('pointerup');
      const selectEraser = () => {
        if (this.locked || this.paintActiveStroke) return;
        this.finishKeyboardStroke();
        this.selectedColor = 0xffffff;
        updatePaletteControls();
        this.announcePaint('Borracha selecionada.');
        this.updateState({ selectedColor: 0xffffff });
      };
      bindPaintTap(eraser, selectEraser);
      const eraserWidth = Math.max(layout.touchTarget, Math.min(eraserCell.width, 80));
      eraserSelection = this.add.graphics();
      eraserSelection.lineStyle(3, 0x14213f, 1);
      eraserSelection.strokeRoundedRect(eraserCell.x - eraserWidth / 2, eraserCell.y - layout.touchTarget / 2,
        eraserWidth, layout.touchTarget, 12);
      this.roundGroup.add(eraserSelection);
      const eraserControl = this.addPaintControl('Borracha', eraserCell.x, eraserCell.y,
        eraserWidth, layout.touchTarget, selectEraser);
      paletteControls.push({ button: eraserControl, color: 0xffffff });
      updatePaletteControls();

      const canvasGfx = this.add.graphics();
      canvasGfx.fillStyle(0xffffff, 1);
      canvasGfx.fillRoundedRect(
        drawingBounds.left,
        drawingBounds.top,
        drawingBounds.width,
        drawingBounds.height,
        16
      );
      canvasGfx.lineStyle(3, 0xe2dfd7, 1);
      canvasGfx.strokeRoundedRect(
        drawingBounds.left,
        drawingBounds.top,
        drawingBounds.width,
        drawingBounds.height,
        16
      );

      const canvasZone = this.add
        .rectangle(
          drawingBounds.left + drawingBounds.width / 2,
          drawingBounds.top + drawingBounds.height / 2,
          drawingBounds.width,
          drawingBounds.height,
          0xffffff,
          0.001
        )
        .setInteractive();

      this.paintBounds = drawingBounds;
      this.paintGraphics = this.add.graphics();
      this.roundGroup.add([canvasGfx, canvasZone, this.paintGraphics]);
      this.target(
        'paint-zone',
        drawingBounds.left + drawingBounds.width / 2,
        drawingBounds.top + drawingBounds.height / 2,
        drawingBounds.width,
        drawingBounds.height,
        'draw-zone'
      );

      this.paintKeyboardPoint = this.paintKeyboardPoint ?? { x: 0.5, y: 0.5 };
      this.paintKeyboardCursor = this.add.graphics();
      this.roundGroup.add(this.paintKeyboardCursor);
      const areaControl = this.addPaintControl('Área de pintura', drawingBounds.left + drawingBounds.width / 2,
        drawingBounds.top + drawingBounds.height / 2, drawingBounds.width, drawingBounds.height);
      this.paintAreaControl = areaControl;
      areaControl.setAttribute('aria-pressed', 'false');
      areaControl.setAttribute('aria-describedby', 'paint-keyboard-help');
      areaControl.addEventListener('keydown', event => this.handlePaintKey(event));
      areaControl.addEventListener('focus', () => {
        this.drawKeyboardCursor(true);
        this.announcePaint('Setas movem. Espaço desenha.');
      });
      areaControl.addEventListener('blur', () => {
        this.finishKeyboardStroke();
        this.drawKeyboardCursor(false);
      });

      let current = null;
      let previous = null;

      canvasZone.on('pointerdown', (pointer) => {
        if (this.locked || this.paintActiveStroke) return;
        this.finishKeyboardStroke();
        current = { color: this.selectedColor, width: this.brushSize / drawingBounds.width, normalizedWidth: true, points: [] };
        this.paintActiveStroke = current;
        this.paintActivePointerId = pointer.id;
        this.paintDirtyBeforePointer = this.paintDirty;
        this.paintSavedBeforePointer = window.__APRINCAR_GAME_STATE__?.paintSaved;
        this.paintConfirmDeleteBeforePointer = this.confirmDelete;
        this.paintConfirmNewBeforePointer = this.confirmNew;
        previous = {
          x: pointer.x,
          y: pointer.y,
          color: this.selectedColor,
          size: this.brushSize
        };
        this.paintStrokes.push(current);
        this.paintDirty = true;
        this.confirmDelete = false;
        this.confirmNew = false;
        current.points.push(this.normPoint(pointer, canvasZone));
        if (new TextEncoder().encode(JSON.stringify({ strokes: this.paintStrokes, savedAt: new Date().toISOString() })).length > 30000) {
          this.cancelPaintPointer();
          current = null;
          previous = null;
          this.statusText.setText('O desenho está cheio. Guarde para preservar sua pintura.');
          return;
        }
        this.updateState({
          paintStrokeCount: this.paintStrokes.length,
          paintSaved: false,
          lastGesture: 'draw'
        });
      });

      canvasZone.on('pointermove', (pointer) => {
        if (this.locked || !pointer.isDown || !current || !previous || pointer.id !== this.paintActivePointerId) return;

        const point = this.normPoint(pointer, canvasZone);
        // The SDK accepts 32 KiB per value. Stop before the limit and leave
        // the already visible drawing intact rather than silently dropping ink.
        current.points.push(point);
        if (new TextEncoder().encode(JSON.stringify({ strokes: this.paintStrokes, savedAt: new Date().toISOString() })).length > 30000) {
          current.points.pop();
          this.statusText.setText('O desenho está cheio. Guarde para preservar sua pintura.');
          return;
        }

        this.paintGraphics.lineStyle(
          previous.size,
          previous.color,
          previous.color === 0xffffff ? 1 : 0.95
        );
        this.paintGraphics.lineBetween(
          previous.x,
          previous.y,
          pointer.x,
          pointer.y
        );
        previous.x = pointer.x;
        previous.y = pointer.y;
      });

      if (this.paintPointerUp) this.input.off('pointerup', this.paintPointerUp);
      if (this.paintPointerUpOutside) this.input.off('pointerupoutside', this.paintPointerUpOutside);
      const finishPointer = (pointer, outside) => {
        if (this.paintActionPointer?.id === pointer.id) this.paintActionPointer = null;
        if (!current || pointer.id !== this.paintActivePointerId) return;
        if (outside || pointer.wasCanceled || pointer.x < 0 || pointer.y < 0 ||
          pointer.x > layout.width || pointer.y > layout.height) {
          this.cancelPaintPointer();
          current = null;
          previous = null;
          this.announcePaint('Continue seu desenho.');
          return;
        }
        if (current?.points.length === 1) {
          current.points.push({ ...current.points[0] });
          if (this.paintSizeExceeded()) {
            this.cancelPaintPointer();
            current = null;
            previous = null;
            this.announcePaint('O desenho está cheio. Guarde para preservar sua pintura.');
            return;
          }
          this.redrawPaint();
        }
        current = null;
        previous = null;
        this.paintActiveStroke = null;
        this.paintActivePointerId = null;
        this.updateState({
          paintStrokeCount: this.paintStrokes.length,
          inputReady: !this.locked
        });
      };
      this.paintPointerUp = pointer => finishPointer(pointer, false);
      this.paintPointerUpOutside = pointer => finishPointer(pointer, true);
      this.input.on('pointerup', this.paintPointerUp);
      this.input.on('pointerupoutside', this.paintPointerUpOutside);

      const commands = {
        Desfazer: () => {
          if (!this.paintStrokes.length) return;
          this.paintStrokes.pop();
          this.paintDirty = true;
          this.confirmDelete = false;
          this.redrawPaint();
          this.updateState({ paintStrokeCount: this.paintStrokes.length, paintSaved: false });
        },
        Novo: () => {
          if (this.paintDirty && !this.confirmNew) {
            this.confirmNew = true;
            this.statusText.setText('Novo novamente para descartar.');
            return;
          }
          this.paintId = null;
          this.selectedColor = C.blue;
          this.loadPainting(null);
          this.onViewportResize();
          this.statusText.setText('Novo desenho.');
        },
        Galeria: () => {
          this.paintGallery = true;
          this.onViewportResize();
          this.statusText.setText(this.paintIds.length ? `Desenhos guardados: ${this.paintIds.length}.` : 'Nenhum desenho guardado.');
        },
        Voltar: () => {
          this.paintGallery = false;
          this.confirmDelete = false;
          this.onViewportResize();
        },
        Excluir: async () => {
          if (!this.paintId) { this.statusText.setText('Este desenho ainda não foi guardado.'); return; }
          if (!this.confirmDelete) { this.confirmDelete = true; this.statusText.setText('Toque em Excluir novamente para confirmar.'); return; }
          this.locked = true;
          try {
            const id = this.paintId;
            const ids = this.paintIds.filter(item => item !== id);
            // Journal the intent so reopening after interruption completes deletion.
            await aprincar.storage.set('paint:index', { version: 1, ids: this.paintIds, pendingDelete: id });
            await aprincar.storage.remove(`paint:${id}`);
            await aprincar.storage.set('paint:index', { version: 1, ids });
            this.paintIds = ids;
            this.paintId = null;
            this.selectedColor = C.blue;
            this.loadPainting(null);
            this.onViewportResize();
            this.statusText.setText('Desenho excluído.');
          } catch (error) {
            this.statusText.setText('Não foi possível excluir o desenho.');
            console.warn('Could not delete drawing', error);
          } finally { this.locked = false; this.updateState({ inputReady: true }); }
        },
        Anterior: () => this.browsePainting(-1),
        Próximo: () => this.browsePainting(1),
        Guardar: async () => {
          const epoch = this.sceneEpoch;
          this.locked = true;
          this.updateState({ inputReady: false });
          let confirmed = false;
          try {
            const id = this.paintId || crypto.randomUUID();
            const ids = this.paintIds.includes(id) ? this.paintIds : [...this.paintIds, id];
            await aprincar.storage.set(`paint:${id}`, {
              version: 3, aspect: this.paintAspect, strokes: this.paintStrokes, savedAt: new Date().toISOString()
            });
            if (epoch !== this.sceneEpoch) return;
            await aprincar.storage.set('paint:index', { version: 1, ids });
            if (epoch !== this.sceneEpoch) return;
            this.paintId = id;
            this.paintIds = ids;
            this.paintDirty = false;
            this.confirmDelete = false;
            const hasInk = this.paintStrokes.some(stroke => stroke.color !== 0xffffff && stroke.points.length > 1);
            if (hasInk) await this.recordOutcome(
              'observed', { creative: true, strokeCount: this.paintStrokes.length },
              { skillId: 'creativity.visual-expression', independent: true, assistance: 'none', difficulty: 0.2, confidence: 0.95 }
            );
            if (epoch !== this.sceneEpoch) return;
            confirmed = true;
            this.statusText.setText('Desenho guardado com carinho! ✨');
            this.updateState({ paintSaved: true, paintId: id, paintCount: ids.length, lastResult: hasInk ? 'observed' : 'saved' });
          } catch (error) {
            if (epoch !== this.sceneEpoch) return;
            this.statusText.setText('Registro não confirmado. Saia e tente de novo.');
            this.updateState({ lastResult: 'error', evidenceStatus: 'unconfirmed', inputReady: false });
            console.warn('Aprincar result could not be confirmed', error);
          } finally {
            if (epoch === this.sceneEpoch) {
              this.locked = !confirmed;
              this.updateState({ inputReady: confirmed });
            }
          }
        }
      };
      const labels = this.paintGallery ? ['Anterior', 'Próximo', 'Excluir', 'Voltar'] : ['Desfazer', 'Novo', 'Galeria', 'Guardar'];
      const actionGrid = window.AprincarLayout.grid(labels.length, actionBounds,
        { cols: compactLandscape ? 2 : 4, gapX: 6, gapY: compactLandscape ? 0 : 2 });
      labels.forEach((label, index) => {
        const cell = actionGrid.points[index];
        const button = this.addCardButton(cell.x, cell.y, cell.width, cell.height, label, label,
          label === 'Guardar' ? C.leaf : C.white, 'action');
        this.roundGroup.list.at(-1)?.setFontSize(Math.min(18, Math.max(12, cell.width / label.length * 1.35)));
        if (label === 'Guardar') this.testTargets.at(-1).value = 'Guardar desenho';
        button.removeAllListeners('pointerup');
        const activate = () => {
          if (this.locked || this.paintActiveStroke) return;
          this.finishKeyboardStroke();
          if (label !== 'Novo') this.confirmNew = false;
          void commands[label]();
        };
        bindPaintTap(button, activate);
        this.addPaintControl(label, cell.x, cell.y, cell.width, cell.height, activate);
      });

      this.positionPaintControls();
      if (restoreFocus) {
        const matching = this.paintControlTargets.find(item => item.button.getAttribute('aria-label') === restoreFocus);
        (matching?.button ?? areaControl).focus({ preventScroll: true });
      }

      window.__APRINCAR_GAME_STATE__ = {
        mode: 'paint',
        variant: 'creative',
        familyId: 'creative',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: null,
        targets: this.testTargets,
        drawingBounds,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        paintStrokeCount: this.paintStrokes.length,
        paintId: this.paintId,
        paintCount: this.paintIds?.length ?? 0,
        paintGallery: Boolean(this.paintGallery),
        attempts: this.attempts,
        inputReady: !this.locked
      };
    }

    normPoint(pointer, zone) {
      const bounds = zone.getBounds();
      return {
        x: Math.round((pointer.x - bounds.left) / bounds.width * 10000) / 10000,
        y: Math.round((pointer.y - bounds.top) / bounds.height * 10000) / 10000
      };
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(PaintFreeScene));
})();
