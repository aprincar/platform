// Pintura Livre — Estúdio de Pintura
(() => {
  const { C } = window.AprincarConstants;
  const PAINT_COLORS = [C.blue, C.coral, C.leaf, C.sun, C.purple, C.orange, 0x14213f];
  const COLOR_NAMES = ['azul', 'coral', 'verde', 'amarela', 'roxa', 'laranja', 'escura'];
  const CONFLICT_MESSAGE = 'Desenho mudou em outro acesso.';
  // Only this explicit host rejection proves the write did not commit.
  const CONFLICT_ERROR = 'Painting changed in another session';

  class PaintFreeScene extends window.AprincarBaseScene {
    removePaintControls() {
      this.detachPaintGesture?.();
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

    createPaintDraft(point) {
      const stroke = { color: this.selectedColor, width: this.brushSize / this.paintBounds.width,
        normalizedWidth: true, points: [point] };
      // Measure the full UTF-8 payload once. Preserve headroom below the SDK's
      // 32 KiB limit and reserve the duplicate point needed to make a tap visible.
      const strokes = [...this.paintStrokes, stroke];
      const bytes = new TextEncoder().encode(JSON.stringify({ strokes, savedAt: new Date().toISOString() })).length;
      if (bytes + 1 + JSON.stringify(point).length > 30000) {
        this.announcePaint('O desenho está cheio. Guarde para preservar sua pintura.');
        return null;
      }
      return { stroke, bytes };
    }

    appendPaintPoint(draft, point) {
      // All new points contain only numeric x/y and serialize as ASCII. Include
      // the separating comma. Do not encode or replay any earlier points here.
      const bytes = draft.bytes + 1 + JSON.stringify(point).length;
      if (bytes > 30000) return false;
      draft.bytes = bytes;
      draft.stroke.points.push(point);
      return true;
    }

    extendPaintDraft(draft, point) {
      const previous = draft.stroke.points.at(-1);
      if (!this.appendPaintPoint(draft, point)) {
        this.announcePaint('O desenho está cheio. Guarde para preservar sua pintura.');
        return false;
      }
      this.drawPaintSegment(draft.stroke, previous, point);
      return true;
    }

    commitPaintDraft(draft, gesture) {
      const points = draft.stroke.points;
      if (points.length === 1) this.extendPaintDraft(draft, { ...points[0] });
      this.paintStrokes.push(draft.stroke);
      this.paintDirty = true;
      this.confirmDelete = false;
      this.confirmNew = false;
      this.updateState({ paintStrokeCount: this.paintStrokes.length, paintSaved: false, lastGesture: gesture });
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
      this.commitPaintDraft(this.paintKeyboardStroke, 'keyboard-draw');
      this.paintKeyboardStroke = null;
      this.paintAreaControl?.setAttribute('aria-pressed', 'false');
    }

    handlePaintKey(event) {
      if (this.locked || this.paintPointer || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter', 'Escape'].includes(event.key)) return;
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
          this.paintKeyboardStroke = this.createPaintDraft({ ...this.paintKeyboardPoint });
          if (!this.paintKeyboardStroke) return;
          this.paintAreaControl?.setAttribute('aria-pressed', 'true');
          this.updateState({ paintStrokeCount: this.paintStrokes.length + 1 });
          this.announcePaint('Setas desenham. Espaço termina.');
        }
        return;
      }
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      const previous = this.paintKeyboardPoint;
      const point = { x: Math.max(0.02, Math.min(0.98, Math.round((previous.x + delta[0] * 0.04) * 10000) / 10000)),
        y: Math.max(0.02, Math.min(0.98, Math.round((previous.y + delta[1] * 0.04) * 10000) / 10000)) };
      if (point.x === previous.x && point.y === previous.y) return;
      if (this.paintKeyboardStroke && !this.extendPaintDraft(this.paintKeyboardStroke, point)) {
        this.finishKeyboardStroke();
        return;
      }
      this.paintKeyboardPoint = point;
      this.drawKeyboardCursor(true);
    }
    async create() {
      this.locked = true;
      await super.create();
      const wrapUp = event => {
        if (event.source === window.parent && event.data?.type === 'APRINCAR_WRAP_UP') void this.keepUnsavedPainting();
      };
      // On a phone, leaving for another app may be the last thing this page sees.
      const hidden = () => { if (document.hidden) void this.keepUnsavedPainting(); };
      window.addEventListener('message', wrapUp);
      document.addEventListener('visibilitychange', hidden);
      this.events.once('destroy', () => {
        window.removeEventListener('message', wrapUp);
        document.removeEventListener('visibilitychange', hidden);
      });
      try {
        await this.restorePaintGallery();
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

    async restorePaintGallery() {
      let index = await aprincar.storage.get('paint:index');
      const validId = id => typeof id === 'string' && id.length > 0 && id !== 'index';
      if (index != null && (!Array.isArray(index.ids) || index.ids.some(id => !validId(id)) ||
        new Set(index.ids).size !== index.ids.length || (index.pendingDelete != null && index.pendingSave != null))) {
        throw new Error('Invalid drawing index');
      }
      // The SDK writes one key at a time. Resume an interrupted operation
      // before presenting the gallery, without inventing evidence on reload.
      if (index?.pendingDelete != null) {
        if (!index.ids.includes(index.pendingDelete)) throw new Error('Invalid pending deletion');
        const recovered = await aprincar.storage.paintCommit('recover', index.pendingDelete);
        if (recovered?.saved !== true || !Array.isArray(recovered.ids)) throw new Error('Deletion recovery not confirmed');
        index = { version: 1, ids: recovered.ids };
      }
      if (index?.pendingSave != null) {
        const id = index.pendingSave;
        if (!validId(id) || index.ids.includes(id)) throw new Error('Invalid pending save');
        const recovered = await aprincar.storage.get(`paint:${id}`);
        if (recovered != null) this.loadPainting(recovered);
        const result = await aprincar.storage.paintCommit('recover', id);
        if (result?.saved !== true || !Array.isArray(result.ids)) throw new Error('Save recovery not confirmed');
        index = { version: 1, ids: result.ids };
      }
      const legacy = !index || index.ids.at(-1) === 'last' ? await aprincar.storage.get('paint:last') : null;
      this.legacyWithoutIndex = Boolean(legacy && !index);
      this.paintIds = index?.ids ?? (legacy ? ['last'] : []);
      this.paintId = this.paintIds.at(-1) ?? null;
      const saved = this.paintId === 'last' ? legacy : this.paintId ? await aprincar.storage.get(`paint:${this.paintId}`) : null;
      if (this.paintId && !saved) throw new Error('Drawing missing from storage');
      this.loadPainting(saved);
    }

    // The child may be about to leave, or the day's time ended. Keep the drawing first.
    async keepUnsavedPainting() {
      if (this.locked) return;
      // A stroke still under the finger or the keyboard also counts.
      this.finishPaintGesture?.();
      this.finishKeyboardStroke();
      if (!this.paintDirty || !this.paintStrokes.length) return;
      this.locked = true;
      this.statusText.setText('Guardando seu desenho…');
      try {
        try {
          await this.storePainting(this.paintConflict === true);
        } catch (error) {
          // Another tab changed the same drawing. Keep both.
          if (error?.message !== CONFLICT_ERROR) throw error;
          await this.storePainting(true);
        }
        this.announcePaint('Seu desenho está guardado.');
        this.updateState({ paintSaved: true, paintId: this.paintId });
      } catch (error) {
        this.announcePaint('Não foi possível guardar o desenho.');
        console.warn('Could not keep the drawing before closing', error);
      } finally { this.locked = false; }
    }

    async storePainting(asCopy = false) {
      const epoch = this.sceneEpoch;
      const id = asCopy ? crypto.randomUUID() : (this.paintId || crypto.randomUUID());
      const creating = asCopy || !this.paintId;
      const result = await aprincar.storage.paintCommit('save', id, {
        version: 3, aspect: this.paintAspect, strokes: this.paintStrokes, savedAt: new Date().toISOString()
      }, !creating, asCopy ? null : (this.paintRevision ?? null));
      if (epoch !== this.sceneEpoch) return;
      if (result?.saved !== true || !Array.isArray(result.ids) || !result.ids.includes(id) ||
          typeof result.revision !== 'string' || !/^[0-9a-f-]{36}$/i.test(result.revision)) throw new Error('Painting save not confirmed');
      this.paintIds = result.ids;
      this.paintId = id;
      this.paintRevision = result.revision;
      this.paintConflict = false;
      this.legacyWithoutIndex = false;
      this.paintDirty = false;
      this.confirmDelete = false;
    }

    loadPainting(saved) {
      if (saved?.revision !== undefined && (typeof saved.revision !== 'string' || !/^[0-9a-f-]{36}$/i.test(saved.revision)))
        throw new Error('Invalid painting revision');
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
      this.paintRevision = saved?.revision ?? null;
      this.paintConflict = false;
      this.paintDirty = false;
      this.confirmDelete = false;
      this.confirmNew = false;
    }

    onViewportResize() {
      if (!this.paintStrokes || !this.paintTexture) return;
      this.nextRound();
      this.redrawPaint();
      this.updateState({ paintStrokeCount: this.paintStrokes.length, paintId: this.paintId });
    }

    drawPaintSegment(stroke, from, to) {
      const { width, height } = this.paintTexture;
      const ctx = this.paintTexture.getContext();
      ctx.globalAlpha = stroke.color === 0xffffff ? 1 : 0.95;
      ctx.strokeStyle = ctx.fillStyle = '#' + stroke.color.toString(16).padStart(6, '0');
      ctx.lineWidth = stroke.normalizedWidth ? stroke.width * width : stroke.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (from.x === to.x && from.y === to.y) {
        ctx.arc(to.x * width, to.y * height, ctx.lineWidth / 2, 0, 2 * Math.PI);
        ctx.fill();
      } else {
        ctx.moveTo(from.x * width, from.y * height);
        ctx.lineTo(to.x * width, to.y * height);
        ctx.stroke();
      }
    }

    redrawPaint() {
      if (!this.paintTexture) return;
      const { width, height } = this.paintTexture;
      this.paintTexture.getContext().clearRect(0, 0, width, height);
      for (const stroke of this.paintStrokes) {
        const points = stroke.points;
        for (let i = 1; i < points.length; i++) this.drawPaintSegment(stroke, points[i - 1], points[i]);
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
        this.loadPainting(saved);
        this.paintId = id;
        this.selectedColor = C.blue;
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
      // Resize can run while an asynchronous restore, save or deletion is pending.
      const locked = this.locked;
      this.clearRound();
      this.locked = locked;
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

      // Phaser dispatches a release on its destination, including touchcancel.
      // Only the same pointer pressing and releasing the same button may act.
      const bindTap = (target, action) => {
        const presses = new WeakMap();
        target.on('pointerdown', pointer => {
          if (pointer.primaryDown && !this.locked && !this.paintPointer) presses.set(pointer, pointer.downTime);
        });
        target.on('pointerup', pointer => {
          const armed = presses.get(pointer) === pointer.downTime;
          presses.delete(pointer);
          if (armed && !pointer.wasCanceled && (pointer.wasTouch || pointer.button === 0)) action();
        });
      };
      const paletteControls = [];
      let eraserSelection;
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
          if (this.locked || this.paintPointer) return;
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
        bindTap(hit, selectColor);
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
        if (this.locked || this.paintPointer) return;
        this.finishKeyboardStroke();
        this.selectedColor = 0xffffff;
        updatePaletteControls();
        this.announcePaint('Borracha selecionada.');
        this.updateState({ selectedColor: 0xffffff });
      };
      bindTap(eraser, selectEraser);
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
      // A single reusable CanvasTexture holds the rendered ink. Phaser otherwise
      // replays every Graphics command on every frame, even with the pen idle.
      const width = Math.ceil(drawingBounds.width);
      const height = Math.ceil(drawingBounds.height);
      if (!this.paintTexture) this.paintTexture = this.textures.createCanvas('paint-ink', width, height);
      else this.paintTexture.setSize(width, height);
      const ink = this.add.image(drawingBounds.left, drawingBounds.top, this.paintTexture.key)
        .setOrigin(0).setDisplaySize(drawingBounds.width, drawingBounds.height);
      this.roundGroup.add([canvasGfx, canvasZone, ink]);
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

      // Keep a live preview out of the saved and undoable strokes. An interrupted
      // gesture can then be discarded without changing earlier ink or dirty state.
      let current = null;
      const finish = (pointer, outside = false) => {
        if (!current || pointer !== this.paintPointer) return;
        const canceled = outside || pointer.wasCanceled || pointer.x < 0 || pointer.y < 0 ||
          pointer.x > layout.width || pointer.y > layout.height;
        if (canceled) this.redrawPaint();
        else this.commitPaintDraft(current, 'draw');
        this.paintPointer = null;
        current = null;
        this.updateState({ paintStrokeCount: this.paintStrokes.length, inputReady: !this.locked });
      };
      canvasZone.on('pointerdown', pointer => {
        if (this.locked || !pointer.primaryDown) return;
        if (this.paintPointer === pointer) finish(pointer, true);
        if (this.paintPointer) return;
        this.finishKeyboardStroke();
        current = this.createPaintDraft(this.normPoint(pointer, canvasZone));
        if (!current) return;
        this.paintPointer = pointer;
        this.updateState({ paintStrokeCount: this.paintStrokes.length + 1 });
      });

      canvasZone.on('pointermove', pointer => {
        if (this.locked || !pointer.isDown || pointer !== this.paintPointer || !current) return;
        this.extendPaintDraft(current, this.normPoint(pointer, canvasZone));
      });

      this.finishPaintGesture = () => { if (this.paintPointer) finish(this.paintPointer); };
      const release = pointer => finish(pointer);
      const cancel = pointer => finish(pointer, true);
      const cancelMouse = event => {
        if (event.type === 'pointercancel' && event.pointerType !== 'mouse') return;
        cancel(this.input.mousePointer);
      };
      const canvas = this.game.canvas;
      this.input.on('pointerup', release);
      this.input.on('pointerupoutside', cancel);
      window.addEventListener('aprincar-mouse-cancel', cancelMouse);
      canvas.addEventListener('pointercancel', cancelMouse);
      this.detachPaintGesture = () => {
        this.input.off('pointerup', release);
        this.input.off('pointerupoutside', cancel);
        window.removeEventListener('aprincar-mouse-cancel', cancelMouse);
        canvas.removeEventListener('pointercancel', cancelMouse);
        this.paintPointer = null;
        this.finishPaintGesture = null;
        this.detachPaintGesture = null;
      };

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
        Galeria: async () => {
          const epoch = this.sceneEpoch;
          this.locked = true;
          this.updateState({ inputReady: false });
          try {
            const index = await aprincar.storage.get('paint:index');
            if (epoch !== this.sceneEpoch) return;
            if (index != null && (!Array.isArray(index.ids) ||
                index.ids.some(id => typeof id !== 'string' || !id.length || id === 'index') ||
                new Set(index.ids).size !== index.ids.length || index.pendingSave != null || index.pendingDelete != null)) {
              throw new Error('Drawing index unavailable');
            }
            const legacy = index == null ? await aprincar.storage.get('paint:last') : null;
            if (epoch !== this.sceneEpoch) return;
            this.paintIds = index?.ids ?? (legacy ? ['last'] : []);
            this.paintGallery = true;
            this.onViewportResize();
            this.updateState({ paintCount: this.paintIds.length });
            this.statusText.setText(this.paintIds.length ? `Desenhos guardados: ${this.paintIds.length}.` : 'Nenhum desenho guardado.');
          } catch (error) {
            if (epoch !== this.sceneEpoch) return;
            this.statusText.setText('Galeria indisponível. Tente de novo.');
            console.warn('Could not refresh drawing gallery', error);
          } finally {
            if (epoch === this.sceneEpoch) {
              this.locked = false;
              this.updateState({ inputReady: true });
            }
          }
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
          const epoch = this.sceneEpoch;
          try {
            const id = this.paintId;
            const result = await aprincar.storage.paintCommit('delete', id, undefined, undefined, this.paintRevision ?? null);
            if (epoch !== this.sceneEpoch) return;
            if (result?.saved !== true || !Array.isArray(result.ids) || result.ids.includes(id)) throw new Error('Deletion not confirmed');
            this.paintIds = result.ids;
            this.paintId = null;
            this.selectedColor = C.blue;
            this.loadPainting(null);
            this.onViewportResize();
            this.statusText.setText('Desenho excluído.');
          } catch (error) {
            if (epoch !== this.sceneEpoch) return;
            this.statusText.setText('Não foi possível excluir o desenho.');
            console.warn('Could not delete drawing', error);
          } finally { if (epoch === this.sceneEpoch) { this.locked = false; this.updateState({ inputReady: true }); } }
        },
        Anterior: () => this.browsePainting(-1),
        Próximo: () => this.browsePainting(1),
        Guardar: async () => {
          const epoch = this.sceneEpoch;
          const asCopy = this.paintConflict === true;
          this.locked = true;
          this.updateState({ inputReady: false });
          let confirmed = false;
          let needsCopy = false;
          let writeConfirmed = false;
          try {
            await this.storePainting(asCopy);
            if (epoch !== this.sceneEpoch) return;
            writeConfirmed = true;
            const hasInk = this.paintStrokes.some(stroke => stroke.color !== 0xffffff && stroke.points.length > 1);
            if (hasInk) await this.recordOutcome(
              'observed', { creative: true, strokeCount: this.paintStrokes.length },
              { skillId: 'creativity.visual-expression', independent: true, assistance: 'none', difficulty: 0.2, confidence: 0.95 }
            );
            if (epoch !== this.sceneEpoch) return;
            confirmed = true;
            if (asCopy) this.onViewportResize();
            this.statusText.setText('Desenho guardado com carinho! ✨');
            this.updateState({ paintSaved: true, paintId: this.paintId, paintCount: this.paintIds.length, lastResult: hasInk ? 'observed' : 'saved' });
          } catch (error) {
            if (epoch !== this.sceneEpoch) return;
            if (!writeConfirmed && error?.message === CONFLICT_ERROR) {
              this.paintConflict = true;
              needsCopy = true;
            } else {
              this.statusText.setText('Registro não confirmado. Saia e tente de novo.');
              this.updateState({ lastResult: 'error', evidenceStatus: 'unconfirmed', inputReady: false });
            }
            console.warn('Aprincar result could not be confirmed', error);
          } finally {
            if (epoch === this.sceneEpoch) {
              this.locked = !confirmed && !needsCopy;
              if (needsCopy) {
                this.onViewportResize();
                this.statusText.setText(CONFLICT_MESSAGE);
                this.paintControlTargets.find(item => item.button.getAttribute('aria-label') === 'Salvar cópia')?.button.focus({ preventScroll: true });
              }
              this.updateState({ inputReady: confirmed || needsCopy });
            }
          }
        }
      };
      commands['Salvar cópia'] = commands.Guardar;
      const labels = this.paintGallery ? ['Anterior', 'Próximo', 'Excluir', 'Voltar'] : ['Desfazer', 'Novo', 'Galeria', this.paintConflict ? 'Salvar cópia' : 'Guardar'];
      const actionGrid = window.AprincarLayout.grid(labels.length, actionBounds,
        { cols: compactLandscape ? 2 : 4, gapX: 6, gapY: compactLandscape ? 0 : 2 });
      labels.forEach((label, index) => {
        const cell = actionGrid.points[index];
        const button = this.addCardButton(cell.x, cell.y, cell.width, cell.height, label, label,
          label === 'Guardar' || label === 'Salvar cópia' ? C.leaf : C.white, 'action');
        const text = this.roundGroup.list.at(-1);
        text.setFontSize(Math.min(18, Math.max(12, cell.width / label.length * 1.35)));
        if (label === 'Guardar' || label === 'Salvar cópia') {
          text.setColor(C.ink);
          if (label === 'Guardar') this.testTargets.at(-1).value = 'Guardar desenho';
          else text.setWordWrapWidth(Math.max(1, cell.width - 12));
        }
        button.removeAllListeners('pointerup');
        const activate = () => {
          if (this.locked || this.paintPointer) return;
          this.finishKeyboardStroke();
          if (label !== 'Novo') this.confirmNew = false;
          void commands[label]();
        };
        bindTap(button, activate);
        this.addPaintControl(label, cell.x, cell.y, cell.width, cell.height, activate);
      });

      this.positionPaintControls();
      if (this.paintConflict) this.statusText.setText(CONFLICT_MESSAGE);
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
        paintSaved: Boolean(this.paintId && !this.paintDirty),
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

  new Phaser.Game(window.createAprincarPhaserConfig(PaintFreeScene, { type: Phaser.CANVAS }));
})();
