// Pintura Livre — Estúdio de Pintura
(() => {
  const { C } = window.AprincarConstants;
  const PAINT_COLORS = [C.blue, C.coral, C.leaf, C.sun, C.purple, C.orange, 0x14213f];

  class PaintFreeScene extends window.AprincarBaseScene {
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
      this.nextRound();
      this.redrawPaint();
      this.updateState({ paintStrokeCount: this.paintStrokes.length, paintId: this.paintId });
    }

    redrawPaint() {
      if (!this.paintGraphics || !this.paintBounds) return;
      this.paintGraphics.clear();
      const bounds = this.paintBounds;
      for (const stroke of this.paintStrokes) {
        const points = stroke.points;
        this.paintGraphics.lineStyle(stroke.normalizedWidth ? stroke.width * bounds.width : stroke.width, stroke.color, stroke.color === 0xffffff ? 1 : 0.95);
        for (let i = 1; i < points.length; i++) {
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

        hit.on('pointerup', () => {
          if (this.locked) return;
          this.selectedColor = color;
          if (window.AprincarAudio) window.AprincarAudio.click();
          this.tweens.add({
            targets: swatch,
            scale: 1.22,
            duration: 100,
            yoyo: true
          });
          this.updateState({ selectedColor: color, lastGesture: 'tap-color' });
        });
      });

      const eraserCell = paletteGrid.points[PAINT_COLORS.length];
      const eraser = this.addCardButton(eraserCell.x, eraserCell.y,
        Math.max(layout.touchTarget, Math.min(eraserCell.width, 80)), layout.touchTarget,
        'Borracha', 'Borracha', C.white, 'action');
      this.roundGroup.list.at(-1)?.setFontSize(12);
      eraser.removeAllListeners('pointerup');
      eraser.on('pointerup', () => {
        if (this.locked) return;
        this.selectedColor = 0xffffff;
        this.statusText.setText('Borracha selecionada.');
        this.updateState({ selectedColor: 0xffffff });
      });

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

      let current = null;
      let previous = null;

      canvasZone.on('pointerdown', (pointer) => {
        if (this.locked) return;
        current = { color: this.selectedColor, width: this.brushSize / drawingBounds.width, normalizedWidth: true, points: [] };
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
          this.paintStrokes.pop();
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
        if (this.locked || !pointer.isDown || !current || !previous) return;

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

      this.input.on('pointerup', () => {
        current = null;
        previous = null;
        this.updateState({
          paintStrokeCount: this.paintStrokes.length,
          inputReady: !this.locked
        });
      });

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
          this.locked = true;
          this.updateState({ inputReady: false });
          let confirmed = false;
          try {
            const id = this.paintId || crypto.randomUUID();
            const ids = this.paintIds.includes(id) ? this.paintIds : [...this.paintIds, id];
            await aprincar.storage.set(`paint:${id}`, {
              version: 3, aspect: this.paintAspect, strokes: this.paintStrokes, savedAt: new Date().toISOString()
            });
            await aprincar.storage.set('paint:index', { version: 1, ids });
            this.paintId = id;
            this.paintIds = ids;
            this.paintDirty = false;
            this.confirmDelete = false;
            const hasInk = this.paintStrokes.some(stroke => stroke.color !== 0xffffff && stroke.points.length > 1);
            if (hasInk) await this.recordOutcome(
              'observed', { creative: true, strokeCount: this.paintStrokes.length },
              { skillId: 'creativity.visual-expression', independent: true, assistance: 'none', difficulty: 0.2, confidence: 0.95 }
            );
            confirmed = true;
            this.statusText.setText('Desenho guardado com carinho! ✨');
            this.updateState({ paintSaved: true, paintId: id, paintCount: ids.length, lastResult: hasInk ? 'observed' : 'saved' });
          } catch (error) {
            this.statusText.setText('Registro não confirmado. Saia e tente de novo.');
            this.updateState({ lastResult: 'error', evidenceStatus: 'unconfirmed', inputReady: false });
            console.warn('Aprincar result could not be confirmed', error);
          } finally {
            this.locked = !confirmed;
            this.updateState({ inputReady: confirmed });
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
        button.on('pointerup', () => {
          if (this.locked) return;
          if (label !== 'Novo') this.confirmNew = false;
          void commands[label]();
        });
      });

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
