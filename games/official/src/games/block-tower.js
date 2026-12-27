// Torre de Blocos — Obra da Torre
(() => {
  const { C, FONT } = window.AprincarConstants;
  const BLOCK_COLORS = [C.purple, C.coral, C.sun, C.leaf, C.sky];

  class BlockTowerScene extends window.AprincarBaseScene {
    createTowerControls() {
      const focused = this.towerControls?.contains(document.activeElement);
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
      this.towerObserver = new ResizeObserver(() => this.positionTowerControls());
      this.towerObserver.observe(this.game.canvas);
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
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:none';
      button.addEventListener('focus', () => {
        button.style.outline = '3px solid #14213f';
        button.style.boxShadow = '0 0 0 6px #fff';
      });
      button.addEventListener('blur', () => {
        button.style.outline = '';
        button.style.boxShadow = '';
      });
      button.addEventListener('click', () => { if (!this.locked) action(); });
      this.towerControls.append(button);
      this.towerControlsList.push({ button, x, y, width, height });
      return button;
    }

    nextRound() {
      const restoreFocus = this.createTowerControls();
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateCountingChallenge({
        rng,
        seed,
        level: this.level,
        theme: 'blocks'
      });

      const layout = this.layout;
      const stage = layout.stage;

      this.selected = 0;
      this.stack = [];
      this.blocks = [];
      this.promptText.setText(`Toque ou arraste ${this.challenge.answer} ${this.challenge.answer === 1 ? 'bloco' : 'blocos'} para a torre`);

      const landscapeShort = !layout.portrait && stage.height < 200;
      const regionHeight = landscapeShort ? layout.height - stage.top - 4 : stage.height;
      const buttonHeight = landscapeShort ? layout.touchTarget : Math.max(layout.touchTarget, 58);
      const compact = layout.portrait && layout.width <= 430;
      this.compactTower = compact || landscapeShort;
      const sourceArea = {
        left: stage.left,
        top: stage.top + (landscapeShort ? 0 : 6),
        width: landscapeShort ? stage.width * 0.53 : stage.width,
        height: landscapeShort ? regionHeight : compact ? Math.max(116, layout.touchTarget * 2 + 8) : Math.max(170, stage.height * 0.40)
      };
      const towerWidth = window.AprincarLayout.clamp(
        landscapeShort ? stage.width * 0.23 : stage.width * 0.56,
        landscapeShort ? 100 : 190,
        layout.portrait ? 250 : 310
      );
      const towerTop = sourceArea.top + sourceArea.height + 10;
      const towerBottom = stage.bottom - buttonHeight - 14;
      const towerHeight = landscapeShort ? regionHeight : compact
        ? Math.max(72, towerBottom - towerTop)
        : window.AprincarLayout.clamp(stage.height * 0.36, 180, layout.portrait ? 260 : 300);
      const towerY = landscapeShort ? stage.top + regionHeight / 2 : compact ? towerTop + towerHeight / 2 : stage.top + stage.height * 0.67;
      const towerX = landscapeShort ? stage.left + sourceArea.width + 8 + towerWidth / 2 : stage.centerX;

      this.towerBounds = {
        left: towerX - towerWidth / 2,
        top: towerY - towerHeight / 2,
        width: towerWidth,
        height: towerHeight
      };

      const towerGuide = this.add.graphics();
      towerGuide.fillStyle(0xeef2ff, 0.52);
      towerGuide.fillRoundedRect(
        this.towerBounds.left,
        this.towerBounds.top,
        this.towerBounds.width,
        this.towerBounds.height,
        18
      );
      towerGuide.lineStyle(2, 0xa5b4fc, 0.75);
      towerGuide.strokeRoundedRect(
        this.towerBounds.left,
        this.towerBounds.top,
        this.towerBounds.width,
        this.towerBounds.height,
        18
      );
      this.roundGroup.add(towerGuide);
      if (compact) {
        this.towerCounter = this.add.text(this.towerBounds.left + 8, this.towerBounds.top + 6, '0 blocos', {
          fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#254184'
        }).setOrigin(0, 0);
        this.roundGroup.add(this.towerCounter);
      } else this.towerCounter = null;

      const sourceCount = 10;
      const cols = window.AprincarLayout.columnsFor(
        sourceCount,
        layout,
        compact ? 5 : layout.portrait ? 4 : 5
      );
      const sourceGrid = window.AprincarLayout.grid(sourceCount, sourceArea, {
        cols,
        gapX: landscapeShort ? 6 : compact ? 6 : layout.portrait ? 8 : 14,
        gapY: landscapeShort ? 4 : layout.portrait ? 8 : 12
      });

      for (let index = 0; index < sourceCount; index += 1) {
        const cell = sourceGrid.points[index];
        const blockColor = BLOCK_COLORS[index % BLOCK_COLORS.length];
        const visualWidth = window.AprincarLayout.clamp(
          cell.width * 0.72,
          landscapeShort ? 40 : 46,
          layout.portrait ? 66 : 78
        );
        const visualHeight = visualWidth * 0.82;
        const hitWidth = Math.max(layout.touchTarget, visualWidth + 8);
        const hitHeight = Math.max(layout.touchTarget, visualHeight + 8);

        const blockContainer = this.add.container(cell.x, cell.y);
        const blockGfx = this.add.graphics();
        window.AprincarVectorArt.drawIsometricBlock(
          blockGfx,
          0,
          0,
          visualWidth,
          visualHeight,
          blockColor
        );

        const hitZone = this.add.rectangle(
          0,
          0,
          hitWidth,
          hitHeight,
          0xffffff,
          0.001
        );

        blockContainer.add([blockGfx, hitZone]);
        blockContainer.setSize(hitWidth, hitHeight);
        this.roundGroup.add(blockContainer);

        const block = {
          id: `block-${index + 1}`,
          container: blockContainer,
          homeX: cell.x,
          homeY: cell.y,
          visualWidth,
          visualHeight
        };
        this.blocks.push(block);
        block.control = this.addTowerControl(`Adicionar bloco ${index + 1} à torre`, cell.x, cell.y, hitWidth, hitHeight, () => {
          if (blockContainer.getData('picked') === true) this.removeBlock(block);
          else this.placeBlock(block);
          this.publishBlocks('keyboard');
        });
        block.control.setAttribute('aria-pressed', 'false');

        this.target(
          block.id,
          cell.x,
          cell.y,
          hitWidth,
          hitHeight,
          'drag-source'
        );
        this.target(
          block.id,
          cell.x,
          cell.y,
          hitWidth,
          hitHeight,
          'toggle'
        );

        window.AprincarInputGestures.attachTapOrDrag(this, blockContainer, {
          threshold: 10,
          onDrag: (pointer) => {
            if (this.locked) return;
            blockContainer.x = pointer.x;
            blockContainer.y = pointer.y;
          },
          onDragEnd: (pointer) => {
            if (this.locked || window.AprincarInputGestures.isCancelled(pointer)) {
              this.syncBlock(block);
              return;
            }

            const inTower = Phaser.Geom.Rectangle.Contains(
              new Phaser.Geom.Rectangle(
                this.towerBounds.left,
                this.towerBounds.top,
                this.towerBounds.width,
                this.towerBounds.height
              ),
              blockContainer.x,
              blockContainer.y
            );

            if (inTower) {
              this.placeBlock(block);
              if (window.AprincarAudio) window.AprincarAudio.drop();
            } else if (blockContainer.getData('picked') === true) {
              this.removeBlock(block);
              if (window.AprincarAudio) window.AprincarAudio.pop();
            } else {
              this.restoreBlock(block);
            }

            this.publishBlocks('drag');
          },
          onTap: () => {
            if (this.locked) return;

            if (blockContainer.getData('picked') === true) {
              this.removeBlock(block);
              if (window.AprincarAudio) window.AprincarAudio.pop();
              this.publishBlocks('tap-remove');
              return;
            }

            this.placeBlock(block);
            if (window.AprincarAudio) window.AprincarAudio.drop();
            this.publishBlocks('tap-fallback');
          }
        });
      }

      const actionY = landscapeShort ? stage.top + regionHeight - buttonHeight / 2 : stage.bottom - buttonHeight / 2 - 4;
      const actionWidth = landscapeShort ? stage.right - (this.towerBounds.left + towerWidth) - 8 : Math.min((stage.width - 10) / 2, 230);
      const removeX = landscapeShort ? stage.right - actionWidth / 2 : stage.centerX - actionWidth / 2 - 5;
      const checkX = landscapeShort ? removeX : stage.centerX + actionWidth / 2 + 5;
      const removeY = landscapeShort ? stage.top + buttonHeight / 2 : actionY;
      {
        const remove = this.addCardButton(removeX, removeY, actionWidth, buttonHeight, 'Remover', '__remove__', C.white, 'action');
        const undo = () => {
          if (this.locked) return;
          const last = this.stack.at(-1);
          if (!last) return;
          this.removeBlock(last);
          if (window.AprincarAudio) window.AprincarAudio.pop();
          this.publishBlocks('undo');
        };
        remove.removeAllListeners('pointerup');
        remove.on('pointerup', pointer => { if (!window.AprincarInputGestures.isCancelled(pointer)) undo(); });
        this.addTowerControl('Remover último bloco', removeX, removeY, actionWidth, buttonHeight, undo);
      }
      const check = this.addCardButton(
        checkX,
        actionY,
        actionWidth,
        buttonHeight,
        'Conferir',
        '__check__',
        C.leaf,
        'action'
      );

      this.target(
        'tower',
        towerX,
        towerY,
        towerWidth,
        towerHeight,
        'stack-zone'
      );

      const checkAnswer = () => {
        if (this.locked) return;
        const ok = this.selected === this.challenge.answer;
        this.submitResult(ok, {
          selected: this.selected,
          target: this.challenge.answer
        });
      };
      check.removeAllListeners('pointerup');
      check.on('pointerup', pointer => { if (!window.AprincarInputGestures.isCancelled(pointer)) checkAnswer(); });
      this.addTowerControl('Conferir torre', checkX, actionY, actionWidth, buttonHeight, checkAnswer);
      this.positionTowerControls();
      if (restoreFocus) this.blocks[0].control.focus();

      window.__APRINCAR_GAME_STATE__ = {
        mode: 'counting',
        variant: 'blocks',
        familyId: 'quantities',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        selectedCount: this.selected,
        stackHeight: this.stack.length,
        blockStates: this.blockSnapshot(),
        towerBounds: this.towerBounds,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        inputReady: true
      };
    }

    placeBlock(block) {
      const container = block.container;
      if (container.getData('picked') !== true) {
        container.setData('picked', true);
        this.stack.push(block);
      }
      this.selected = this.stack.length;
      this.syncStack();
      this.tweens.add({
        targets: container,
        angle: 2,
        duration: 90,
        yoyo: true
      });
    }

    removeBlock(block) {
      block.container.setData('picked', false);
      this.stack = this.stack.filter((item) => item !== block);
      this.selected = this.stack.length;
      this.restoreBlock(block);
      this.syncStack();
    }

    restoreBlock(block) {
      block.container.x = block.homeX;
      block.container.y = block.homeY;
      block.container.setAlpha(1);
      block.container.setScale(1);
    }

    syncBlock(block) {
      if (block.container.getData('picked') === true) this.syncStack();
      else this.restoreBlock(block);
    }

    syncStack() {
      const countForSpacing = Math.max(1, Math.max(this.stack.length, this.challenge.answer));
      const scale = this.compactTower
        ? (countForSpacing >= 6 ? 0.68 : 0.9)
        : this.challenge.answer >= 8 ? 0.72 : this.challenge.answer >= 6 ? 0.80 : 0.90;
      const baseY = this.compactTower
        ? this.towerBounds.top + this.towerBounds.height - 30 * scale - 6
        : this.towerBounds.top + this.towerBounds.height - 32;
      const spacing = this.compactTower
        ? Math.min(36, Math.max(4, (baseY - this.towerBounds.top - 26 - 30 * scale) / Math.max(1, countForSpacing - 1)))
        : window.AprincarLayout.clamp((this.towerBounds.height - 52) / Math.max(1, countForSpacing - 1), 24, 48);

      this.stack.forEach((block, index) => {
        block.container.x = this.towerBounds.left + this.towerBounds.width / 2;
        block.container.y = baseY - index * spacing;
        block.container.setAlpha(1);
        block.container.setScale(scale);
      });

      this.selected = this.stack.length;
      for (const [index, block] of this.blocks.entries()) {
        const picked = block.container.getData('picked') === true;
        block.control.setAttribute('aria-pressed', String(picked));
        block.control.setAttribute('aria-label', `${picked ? 'Remover' : 'Adicionar'} bloco ${index + 1} ${picked ? 'da' : 'à'} torre`);
      }
      this.towerStatus.textContent = `${this.selected} ${this.selected === 1 ? 'bloco' : 'blocos'} na torre`;
      if (this.towerCounter) this.towerCounter.setText(`${this.selected} ${this.selected === 1 ? 'bloco' : 'blocos'}`);
    }

    blockSnapshot() {
      return this.blocks.map((block) => ({
        id: block.id,
        picked: block.container.getData('picked') === true,
        x: block.container.x,
        y: block.container.y,
        homeX: block.homeX,
        homeY: block.homeY,
        stackIndex: this.stack.indexOf(block)
      }));
    }

    publishBlocks(lastGesture) {
      for (const block of this.blocks) {
        for (const target of this.testTargets) {
          if (
            target.value === block.id &&
            (target.kind === 'drag-source' || target.kind === 'toggle')
          ) {
            target.x = block.container.x;
            target.y = block.container.y;
          }
        }
      }

      this.updateState({
        targets: this.testTargets,
        selectedCount: this.selected,
        stackHeight: this.stack.length,
        blockStates: this.blockSnapshot(),
        towerBounds: this.towerBounds,
        lastGesture,
        inputReady: !this.locked
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(BlockTowerScene));
})();
