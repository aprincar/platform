// Torre de Blocos — Obra da Torre
(() => {
  const { C, FONT } = window.AprincarConstants;
  const BLOCK_COLORS = [C.purple, C.coral, C.sun, C.leaf, C.sky];

  class BlockTowerScene extends window.AprincarBaseScene {
    updateState(values) {
      super.updateState(values);
      for (const { button } of this.towerControlsList ?? []) {
        if (this.locked) button.setAttribute('aria-disabled', 'true');
        else button.removeAttribute('aria-disabled');
      }
    }

    createTowerControls() {
      const focused = this.towerControlsList?.findIndex(({ button }) => button === document.activeElement) ?? -1;
      this.towerObserver?.disconnect();
      this.towerControls?.remove();
      const layer = document.createElement('div');
      layer.setAttribute('role', 'group');
      layer.setAttribute('aria-label', 'Controles da torre');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      const status = document.createElement('span');
      status.setAttribute('aria-live', 'polite');
      status.setAttribute('aria-atomic', 'true');
      status.setAttribute('data-tower-count', '');
      status.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      layer.append(status);
      document.body.append(layer);
      this.towerControls = layer;
      this.towerStatus = status;
      this.towerControlsList = [];
      const parent = this.game.canvas.parentElement;
      this.towerObserver = new ResizeObserver(() => {
        // WebKit may resize the iframe without notifying Phaser on the return rotation.
        const rect = parent?.getBoundingClientRect();
        if (rect?.width > 0 && rect.height > 0 &&
            (Math.abs(rect.width - this.scale.width) >= 1 || Math.abs(rect.height - this.scale.height) >= 1)) {
          this.scale.getParentBounds();
          this.scale.refresh();
        }
        this.positionTowerControls();
      });
      this.towerObserver.observe(this.game.canvas);
      if (parent) this.towerObserver.observe(parent);
      if (!this.towerCleanupRegistered) {
        this.towerCleanupRegistered = true;
        this.events.once('shutdown', () => {
          this.towerObserver?.disconnect();
          this.towerControls?.remove();
          this.towerCleanupRegistered = false;
        });
      }
      return focused;
    }

    positionTowerControls() {
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, width, height } of this.towerControlsList) {
        Object.assign(button.style, {
          left: `${rect.left + (x - width / 2) * sx}px`,
          top: `${rect.top + (y - height / 2) * sy}px`,
          width: `${width * sx}px`, height: `${height * sy}px`
        });
      }
    }

    addTowerControl(label, x, y, width, height, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      if (this.locked) button.setAttribute('aria-disabled', 'true');
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:none';
      button.addEventListener('focus', () => {
        button.style.outline = '3px solid #14213f';
        button.style.boxShadow = '0 0 0 6px #fff';
      });
      button.addEventListener('blur', () => {
        button.style.outline = '';
        button.style.boxShadow = '';
      });
      button.addEventListener('click', () => { if (!this.locked && !this.press) action(); });
      this.towerControls.append(button);
      this.towerControlsList.push({ button, x, y, width, height });
      return button;
    }

    nextRound() {
      this.clearRound();
      const seed = (Date.now() % 100000) + this.level * 97;
      this.challenge = generateCountingChallenge({
        rng: createSeededRandom(seed), seed, level: this.level, theme: 'blocks'
      });
      this.renderTower();
    }

    onViewportResize() {
      if (!this.challenge || !this.roundGroup) return;
      if (this.renderedLayout?.width === this.layout.width && this.renderedLayout.height === this.layout.height) return;
      // Preserve the actual order, pending evidence, retry state and assistance.
      // Only an explicit check can end an attempt.
      const ids = this.stack.map(block => block.id);
      this.tweens.killTweensOf(this.roundGroup.list);
      this.roundGroup.destroy(true);
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.renderTower(ids);
    }

    towerLayout() {
      const { stage, width, height, touchTarget } = this.layout;
      const { clamp } = window.AprincarLayout;
      // The shared stage's minimum height can extend into the feedback area.
      const horizontal = width >= 492 && stage.bottom - stage.top < 410;
      let top = stage.top;
      let bottom = stage.bottom - 4;
      if (horizontal && bottom - top < 2 * touchTarget + 8) {
        if (this.embeddedHud) {
          const shift = Math.min(16, 2 * touchTarget + 8 - (bottom - top));
          this.gameHud.style.setProperty('--game-hud-prompt', (top - this.layout.header.height - shift) + 'px');
          top -= shift;
        } else {
          bottom = height - 60;
        }
      }
      const available = bottom - top;
      const buttonHeight = horizontal ? touchTarget : Math.max(touchTarget, 58);
      const actionWidth = horizontal ? clamp(stage.width * 0.22, 100, 210) : Math.min((stage.width - 10) / 2, 230);
      const actionX = horizontal ? stage.right - actionWidth / 2 : stage.centerX + actionWidth / 2 + 5;
      const actionY = bottom - buttonHeight / 2;
      const undoX = horizontal ? actionX : width - actionX;
      const undoY = horizontal ? top + buttonHeight / 2 : actionY;
      const bankWidth = horizontal ? Math.max(264, stage.width * 0.53) : Math.min(850, stage.width);
      const bankHeight = horizontal ? available : clamp(available * 0.36, 108, 250);
      const bank = {
        left: horizontal ? stage.left : stage.centerX - bankWidth / 2,
        top, width: bankWidth, height: bankHeight
      };
      const towerWidth = horizontal ? stage.width - bankWidth - actionWidth - 16 : clamp(stage.width * 0.56, 190, 310);
      const remaining = available - bankHeight - buttonHeight - 20;
      const towerHeight = horizontal ? available : Math.min(300, remaining);
      const towerX = horizontal ? stage.left + bankWidth + 8 + towerWidth / 2 : stage.centerX;
      const towerY = horizontal ? top + available / 2 : top + bankHeight + 10 + remaining / 2;
      return { bank, buttonHeight, actionWidth, actionX, actionY, undoX, undoY,
        towerX, towerY, towerWidth, towerHeight };
    }

    renderTower(previousIds) {
      const focused = this.createTowerControls();
      const layout = this.renderedLayout = this.layout;
      this.blocks = [];
      this.stack = [];
      this.press = null;
      this.levelText.setText(`Fase ${this.level}`);
      this.promptText.setText(`Toque ou arraste ${this.challenge.answer} ${this.challenge.answer === 1 ? 'bloco' : 'blocos'} para a torre`);
      const { bank, buttonHeight, actionWidth, actionX, actionY, undoX, undoY,
        towerX, towerY, towerWidth, towerHeight } = this.towerLayout();
      this.towerBounds = {
        left: towerX - towerWidth / 2, top: towerY - towerHeight / 2,
        width: towerWidth, height: towerHeight
      };
      const towerGuide = this.add.graphics();
      towerGuide.fillStyle(0xeef2ff, 0.52);
      towerGuide.fillRoundedRect(this.towerBounds.left, this.towerBounds.top, towerWidth, towerHeight, 18);
      towerGuide.lineStyle(2, 0xa5b4fc, 0.75);
      towerGuide.strokeRoundedRect(this.towerBounds.left, this.towerBounds.top, towerWidth, towerHeight, 18);
      this.towerCounter = this.add.text(towerX, this.towerBounds.top + 5, '0 blocos', {
        fontFamily: FONT, fontSize: towerWidth < 180 ? '14px' : '16px', fontStyle: 'bold', color: '#254184'
      }).setOrigin(0.5, 0);
      this.roundGroup.add([towerGuide, this.towerCounter]);
      const tower = this.add.zone(towerX, towerY, towerWidth, towerHeight).setInteractive({ useHandCursor: true });
      tower.on('pointerdown', pointer => this.beginPress(pointer, tower, this.stackBlockAt(pointer)));
      this.roundGroup.add(tower);
      this.target('tower', towerX, towerY, towerWidth, towerHeight, 'stack-zone');
      const grid = window.AprincarLayout.grid(10, bank, { cols: 5, gapX: 6, gapY: 6 });
      grid.points.forEach((cell, index) => this.addBlock(cell, index));
      this.addAction(undoX, undoY, actionWidth, buttonHeight, 'Remover', 'Remover último bloco', C.white, () => {
        const last = this.stack.at(-1);
        if (last) this.toggleBlock(last, 'undo');
      });
      this.addAction(actionX, actionY, actionWidth, buttonHeight, 'Conferir', 'Conferir torre', C.leaf, () => this.checkTower());
      this.bindGestures();
      if (previousIds) {
        this.stack = previousIds.map(id => this.blocks.find(block => block.id === id));
      }
      this.syncStack();
      this.positionTowerControls();
      if (focused >= 0) this.towerControlsList[previousIds ? focused : 0].button.focus({ preventScroll: true });
      window.__APRINCAR_GAME_STATE__ = {
        ...(previousIds ? window.__APRINCAR_GAME_STATE__ : {}),
        mode: 'counting', variant: 'blocks', familyId: 'quantities',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level, challenge: this.challenge,
        viewport: { width: layout.width, height: layout.height, portrait: layout.portrait },
        attempts: this.attempts
      };
      this.publishBlocks();
    }

    addBlock(cell, index) {
      const { touchTarget } = this.layout;
      const color = BLOCK_COLORS[index % BLOCK_COLORS.length];
      const visualWidth = Math.min(78, cell.width - 8, (cell.height - 14) / 0.82);
      const visualHeight = visualWidth * 0.82;
      const w = Math.min(cell.width, Math.max(touchTarget, visualWidth + 8));
      const h = Math.min(cell.height, Math.max(touchTarget, visualHeight + 14));
      const container = this.add.container(cell.x, cell.y);
      const blockGfx = this.add.graphics();
      window.AprincarVectorArt.drawIsometricBlock(blockGfx, 0, 0, visualWidth, visualHeight, color);
      container.add([blockGfx, this.add.rectangle(0, 0, visualWidth, visualHeight, 0xffffff, 0.001)]);
      container.setSize(visualWidth, visualHeight);

      // A selected piece leaves a visible remove control in its own slot.
      // The stack itself is one drop zone, never ten overlapping buttons.
      const marker = this.add.graphics();
      const radius = Math.min(w, h) * 0.34;
      marker.lineStyle(3, color, 1);
      marker.strokeCircle(0, 0, radius);
      marker.lineStyle(4, 0x14213f, 1);
      marker.lineBetween(-radius / 2, 0, radius / 2, 0);
      const slot = this.add.container(cell.x, cell.y, [marker]);
      slot.setSize(w, h).setInteractive({ useHandCursor: true });
      this.roundGroup.add([slot, container]);
      const block = {
        id: `block-${index + 1}`, container, slot: { container: slot, marker },
        homeX: cell.x, homeY: cell.y, visualWidth, visualHeight
      };
      this.blocks.push(block);
      slot.on('pointerdown', pointer => this.beginPress(pointer, slot, block));
      block.control = this.addTowerControl(`Adicionar bloco ${index + 1} à torre`, cell.x, cell.y, w, h, () => this.toggleBlock(block, 'keyboard'));
      this.target(block.id, cell.x, cell.y, w, h, 'drag-source');
      this.target(block.id, cell.x, cell.y, w, h, 'toggle');
    }

    addAction(x, y, width, height, label, accessibleName, color, action) {
      const button = this.addCardButton(x, y, width, height, label, label, color, 'action');
      const text = this.roundGroup.list.at(-1);
      text.setColor(C.ink);
      if (text.width > width - 16) text.setScale((width - 16) / text.width);
      button.removeAllListeners('pointerup');
      button.on('pointerdown', pointer => this.beginPress(pointer, button, null, action));
      this.addTowerControl(accessibleName, x, y, width, height, action);
    }

    checkTower() {
      if (this.locked || this.press) return;
      const selected = this.stack.length;
      const target = this.challenge.answer;
      const unique = new Set(this.stack.map(block => block.id));
      const ok = selected === target && unique.size === selected && this.stack.every(block => this.blocks.includes(block));
      this.submitResult(ok, { selected, target });
    }

    stackBlockAt(pointer) {
      // One surface: pick the closest visible layer, including when all ten fit in a short viewport.
      return this.stack.find(({ container, visualWidth, visualHeight }) =>
        Math.abs(pointer.x - container.x) <= visualWidth * container.scaleX / 2 &&
        Math.abs(pointer.y - container.y) <= visualHeight * container.scaleY / 2
      );
    }

    beginPress(pointer, target, block, action) {
      if (this.locked || this.press || !pointer.primaryDown || (!block && !action)) return;
      this.press = { pointer, downTime: pointer.downTime, target, block, action, dragging: false };
    }

    bindGestures() {
      const move = pointer => {
        const press = this.press;
        if (!press?.block || pointer !== press.pointer || pointer.downTime !== press.downTime) return;
        if (!press.dragging && pointer.getDistance() < 10) return;
        // A minus in the bank is a tap control, not a second copy to drag.
        if (press.target === press.block.slot.container && this.stack.includes(press.block)) return;
        press.dragging = true;
        this.roundGroup.bringToTop(press.block.container);
        press.block.container.setPosition(pointer.x, pointer.y).setScale(1);
      };
      const release = (pointer, over) => {
        const press = this.press;
        if (!press || pointer !== press.pointer) return;
        this.press = null;
        if (this.locked || press.downTime !== pointer.downTime || window.AprincarInputGestures.isCancelled(pointer) ||
            (!pointer.wasTouch && pointer.button !== 0)) {
          if (press.dragging) this.syncStack();
          return;
        }
        const { target, action, block, dragging } = press;
        if (dragging) {
          const { left, top, width, height } = this.towerBounds;
          const inTower = pointer.x >= left && pointer.x < left + width && pointer.y >= top && pointer.y < top + height;
          const inBank = this.blocks.some(b => over.includes(b.slot.container));
          const picked = this.stack.includes(block);
          if ((!picked && inTower) || (picked && inBank)) this.toggleBlock(block, 'drag');
          else this.syncStack();
        } else if (over.includes(target)) {
          // Phaser reports pointerup at the destination even if a press began elsewhere.
          if (action) action();
          else this.toggleBlock(block, this.stack.includes(block) ? 'tap-remove' : 'tap-fallback');
        }
      };
      const cancel = () => {
        if (this.press?.dragging) this.syncStack();
        this.press = null;
      };
      this.input.on('pointermove', move);
      this.input.on('pointerup', release);
      this.input.on('pointerupoutside', cancel);
      window.addEventListener('blur', cancel);
      this.roundGroup.once('destroy', () => {
        this.input.off('pointermove', move);
        this.input.off('pointerup', release);
        this.input.off('pointerupoutside', cancel);
        window.removeEventListener('blur', cancel);
      });
    }

    toggleBlock(block, gesture) {
      if (this.locked || this.press || !this.blocks.includes(block)) return;
      const removing = this.stack.includes(block);
      if (removing) this.stack = this.stack.filter(item => item !== block);
      else this.stack.push(block);
      this.syncStack();
      if (removing) window.AprincarAudio?.pop();
      else window.AprincarAudio?.drop();
      this.publishBlocks(gesture);
    }

    syncStack() {
      const { left, top, width, height } = this.towerBounds;
      const { visualWidth, visualHeight } = this.blocks[0];
      // Keep the full pile below the counter, including an excess of ten on level one.
      const capacity = Math.max(3, this.stack.length, this.challenge.answer);
      const scaleX = Math.min(0.92, (width - 12) / visualWidth);
      const spacing = Math.min(visualHeight * scaleX, (height - 32) / (capacity + 0.55));
      const scaleY = spacing / visualHeight;
      const baseY = top + height - spacing / 2 - 12 * scaleY - 3;
      this.stack.forEach((block, index) => {
        block.container.setPosition(left + width / 2, baseY - index * spacing).setScale(scaleX, scaleY);
        this.roundGroup.bringToTop(block.container);
      });
      for (const [index, block] of this.blocks.entries()) {
        const picked = this.stack.includes(block);
        if (!picked) block.container.setPosition(block.homeX, block.homeY).setScale(1);
        block.slot.marker.setVisible(picked);
        block.control.setAttribute('aria-pressed', String(picked));
        block.control.setAttribute('aria-label', `${picked ? 'Remover' : 'Adicionar'} bloco ${index + 1} ${picked ? 'da' : 'à'} torre`);
      }
      const count = this.stack.length;
      const label = `${count} ${count === 1 ? 'bloco' : 'blocos'}`;
      this.towerStatus.textContent = `${label} na torre`;
      this.towerCounter.setText(label);
    }

    blockSnapshot() {
      return this.blocks.map(block => ({
        id: block.id, picked: this.stack.includes(block),
        x: block.container.x, y: block.container.y,
        homeX: block.homeX, homeY: block.homeY,
        stackIndex: this.stack.indexOf(block)
      }));
    }

    publishBlocks(lastGesture) {
      for (const block of this.blocks) {
        const visible = this.stack.includes(block) ? block.slot : block;
        for (const target of this.testTargets) {
          if (target.value !== block.id) continue;
          target.x = visible.container.x;
          target.y = visible.container.y;
        }
      }
      this.updateState({
        targets: this.testTargets, selectedCount: this.stack.length,
        stackHeight: this.stack.length, blockStates: this.blockSnapshot(),
        towerBounds: this.towerBounds,
        ...(lastGesture ? { lastGesture } : {}),
        inputReady: !this.locked
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(BlockTowerScene));
})();
