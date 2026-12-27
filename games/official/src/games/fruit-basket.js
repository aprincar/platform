// Cesta de Frutas — Feira da Cesta
(() => {
  const { C, FONT } = window.AprincarConstants;
  const FRUIT_TYPES = ['apple', 'banana', 'grape', 'orange', 'pear', 'strawberry', 'watermelon', 'pineapple', 'mango', 'kiwi'];
  const isCancelled = pointer => ['touchcancel', 'pointercancel'].includes(pointer?.event?.type);

  class FruitBasketScene extends window.AprincarBaseScene {
    layoutChrome() {
      super.layoutChrome();
      const layout = this.layout;
      if (this.embeddedHud && !layout.portrait && layout.stage.bottom - layout.stage.top < 118) {
        // Short landscape screens have limited real space between the native HUD rows.
        const promptHeight = 36;
        const footerHeight = 36;
        layout.stage.top = layout.header.height + promptHeight;
        layout.stage.bottom = layout.height - footerHeight;
        layout.stage.height = layout.stage.bottom - layout.stage.top;
        layout.stage.centerY = (layout.stage.top + layout.stage.bottom) / 2;
        this.gameHud.style.setProperty('--game-hud-prompt', promptHeight + 'px');
        this.gameHud.style.setProperty('--game-hud-footer', footerHeight + 'px');
      }
    }

    nextRound() {
      this.clearRound();
      this.counterBadge?.remove();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateBasketChallenge({ rng, seed, level: this.level });

      const layout = this.layout;
      const stage = layout.stage;

      this.selected = 0;
      this.basket = [];
      this.fruits = [];
      const { operation, startCount, change, answer } = this.challenge;
      const fruitLabel = count => count === 1 ? 'fruta' : 'frutas';
      const instruction = operation === 'add'
        ? `Há ${startCount} ${fruitLabel(startCount)}. Coloque mais ${change}.`
        : operation === 'subtract'
          ? `Há ${startCount} ${fruitLabel(startCount)}. Retire ${change}.`
          : `Separe ${answer} ${fruitLabel(answer)} para o lanche.`;
      this.promptText.setText(instruction);

      const buttonHeight = Math.max(layout.touchTarget, 58);
      const side = !layout.portrait;
      const actualHeight = stage.bottom - stage.top;
      const gap = 8;
      const actionColumn = Math.min(132, Math.max(104, stage.width * 0.17));
      const bankWidth = Math.floor((stage.width - actionColumn - gap * 2) * 0.54);
      const basketWidth = side ? stage.width - actionColumn - gap * 2 - bankWidth : window.AprincarLayout.clamp(
        stage.width * 0.82,
        250,
        layout.portrait ? 330 : 380
      );
      const basketHeight = side ? actualHeight - 4 : window.AprincarLayout.clamp(
        stage.height * 0.17,
        88,
        118
      );
      const basketY = side ? (stage.top + stage.bottom) / 2 : stage.top + stage.height * 0.67;
      const basketX = side ? stage.left + bankWidth + gap + basketWidth / 2 : stage.centerX;

      this.basketBounds = {
        left: basketX - basketWidth / 2,
        top: basketY - basketHeight / 2,
        width: basketWidth,
        height: basketHeight
      };

      const basketContainer = this.add.container(basketX, basketY);
      const basketGfx = this.add.graphics();
      basketGfx.fillStyle(0x0f172a, 0.10);
      basketGfx.fillEllipse(0, basketHeight * 0.48, basketWidth * 0.9, basketHeight * 0.24);
      basketGfx.fillStyle(0x9a5a27, 1);
      basketGfx.fillRoundedRect(-basketWidth / 2, -basketHeight / 2, basketWidth, basketHeight, 22);
      basketGfx.fillStyle(0xc9823c, 1);
      basketGfx.fillRoundedRect(-basketWidth / 2 + 5, -basketHeight / 2 + 5, basketWidth - 10, basketHeight - 10, 18);
      basketGfx.fillStyle(0xe0a55e, 0.72);
      basketGfx.fillRoundedRect(-basketWidth / 2 + 9, -basketHeight / 2 + 10, basketWidth - 18, 15, 8);
      basketGfx.lineStyle(3, 0x9a5a27, 0.72);
      for (
        let x = -basketWidth / 2 + 28;
        x <= basketWidth / 2 - 28;
        x += Math.max(28, basketWidth / 9)
      ) {
        basketGfx.lineBetween(
          x,
          -basketHeight / 2 + 8,
          x,
          basketHeight / 2 - 8
        );
      }

      // Keep the current quantity legible above the fruit slots. Text is
      // native HTML, not a number painted behind the moving fruit graphics.
      const counterBadge = document.createElement('div');
      counterBadge.className = 'aprincar-basket-counter';
      counterBadge.setAttribute('aria-live', 'polite');
      counterBadge.textContent = 'Na cesta: 0';
      document.body.append(counterBadge);
      this.counterBadge = counterBadge;
      this.positionCounter();
      if (!this.counterCleanupRegistered) {
        this.counterCleanupRegistered = true;
        const cleanup = () => { this.counterBadge?.remove(); this.counterCleanupRegistered = false; };
        this.events.once('shutdown', cleanup);
        this.events.once('destroy', cleanup);
      }
      basketContainer.add(basketGfx);
      this.roundGroup.add(basketContainer);

      const count = Math.min(10, Math.max(this.challenge.startCount, this.challenge.answer) + 3);
      const fruitArea = {
        left: stage.left,
        top: stage.top + (side ? 2 : 6),
        width: side ? bankWidth : stage.width,
        height: side ? actualHeight - 4 : Math.max(170, stage.height * 0.43)
      };
      const cols = window.AprincarLayout.columnsFor(
        count,
        layout,
        layout.portrait ? 4 : 5
      );
      const fruitGrid = window.AprincarLayout.grid(count, fruitArea, {
        cols,
        gapX: side ? 4 : 8,
        gapY: side ? 4 : 8
      });

      const slotCols = Math.min(5, count);
      const slotRows = Math.ceil(count / slotCols);
      const slotWidth = basketWidth / slotCols;
      const countStrip = 28;
      const slotHeight = (basketHeight - countStrip) / Math.max(1, slotRows);
      this.basketSlots = Array.from({ length: count }, (_, index) => {
        const col = index % slotCols;
        const row = Math.floor(index / slotCols);
        return {
          x:
            this.basketBounds.left +
            slotWidth * col +
            slotWidth / 2,
          y:
            this.basketBounds.top + countStrip +
            slotHeight * row +
            slotHeight / 2,
          width: slotWidth,
          height: slotHeight
        };
      });

      for (let index = 0; index < count; index += 1) {
        const cell = fruitGrid.points[index];
        const fruitType = FRUIT_TYPES[index % FRUIT_TYPES.length];
        const visualSize = side ? Math.min(62, Math.max(24, Math.min(cell.width, cell.height) * 0.70)) : window.AprincarLayout.clamp(
          Math.min(cell.width, cell.height) * 0.64,
          46,
          layout.portrait ? 62 : 70
        );
        const hitSize = side ? Math.min(Math.max(layout.touchTarget, visualSize + 10), cell.width - 2, cell.height - 2) : Math.max(layout.touchTarget, visualSize + 10);

        const fruitContainer = this.add.container(cell.x, cell.y);
        const fruitGfx = this.add.graphics();
        window.AprincarVectorArt.drawFruit(
          fruitGfx,
          fruitType,
          0,
          0,
          visualSize
        );

        const hitZone = this.add.circle(0, 0, hitSize / 2, 0xffffff, 0.001);
        fruitContainer.add([fruitGfx, hitZone]);
        fruitContainer.setSize(hitSize, hitSize);
        this.roundGroup.add(fruitContainer);

        const fruit = {
          id: `fruit-${index + 1}`,
          container: fruitContainer,
          homeX: cell.x,
          homeY: cell.y,
          visualSize,
          hitSize
        };
        this.fruits.push(fruit);

        this.target(fruit.id, cell.x, cell.y, hitSize, hitSize, 'drag-source');
        this.target(fruit.id, cell.x, cell.y, hitSize, hitSize, 'toggle');

        window.AprincarInputGestures.attachTapOrDrag(this, fruitContainer, {
          threshold: 10,
          onDrag: (pointer) => {
            if (this.locked) return;
            fruitContainer.x = pointer.x;
            fruitContainer.y = pointer.y;
          },
          onDragEnd: (pointer) => {
            if (isCancelled(pointer)) {
              this.syncFruit(fruit);
              this.publishFruits('cancel');
              return;
            }
            if (this.locked) {
              this.syncFruit(fruit);
              return;
            }

            const inBasket = Phaser.Geom.Rectangle.Contains(
              new Phaser.Geom.Rectangle(
                this.basketBounds.left,
                this.basketBounds.top,
                this.basketBounds.width,
                this.basketBounds.height
              ),
              fruitContainer.x,
              fruitContainer.y
            );

            if (inBasket) {
              this.placeFruit(fruit);
              if (window.AprincarAudio) window.AprincarAudio.drop();
            } else if (fruitContainer.getData('picked') === true) {
              this.removeFruit(fruit);
              if (window.AprincarAudio) window.AprincarAudio.pop();
            } else {
              this.restoreFruit(fruit);
            }

            this.publishFruits('drag');
          },
          onTap: (pointer) => {
            if (this.locked || isCancelled(pointer)) return;

            if (fruitContainer.getData('picked') === true) {
              this.removeFruit(fruit);
              if (window.AprincarAudio) window.AprincarAudio.pop();
              this.publishFruits('tap-remove');
              return;
            }

            this.placeFruit(fruit);
            this.tweens.add({
              targets: basketContainer,
              scale: 1.04,
              duration: 100,
              yoyo: true
            });
            if (window.AprincarAudio) window.AprincarAudio.drop();
            this.publishFruits('tap-fallback');
          }
        });
      }

      // The initial collection is genuine: the same fruit pieces can be moved
      // or taken back, not merely a number painted onto an empty basket.
      for (const fruit of this.fruits.slice(0, this.challenge.startCount)) this.placeFruit(fruit);
      for (const fruit of this.fruits) {
        for (const target of this.testTargets) {
          if (target.value === fruit.id) {
            target.x = fruit.container.x;
            target.y = fruit.container.y;
            if (side) { target.w = fruit.hitSize * fruit.container.scaleX; target.h = fruit.hitSize * fruit.container.scaleY; }
          }
        }
      }

      this.target(
        'basket',
        basketX,
        basketY,
        basketWidth,
        basketHeight,
        'drop-zone'
      );

      const actionWidth = side ? actionColumn : Math.min(180, (stage.width - 12) / 2);
      const actionHeight = side ? Math.max(layout.touchTarget, Math.min(buttonHeight, (actualHeight - gap - 4) / 2)) : buttonHeight;
      const actionY = stage.bottom - buttonHeight / 2 - 4;
      const actionX = stage.right - actionColumn / 2;
      const remove = this.addCardButton(side ? actionX : stage.centerX - actionWidth / 2 - 6,
        side ? (stage.top + stage.bottom - actionHeight - gap) / 2 : actionY, actionWidth,
        actionHeight, 'Retirar', '__remove__', C.white, 'action');
      remove.removeAllListeners('pointerup');
      remove.on('pointerup', () => {
        if (this.locked || !this.basket.length) return;
        this.removeFruit(this.basket.at(-1));
        if (window.AprincarAudio) window.AprincarAudio.pop();
        this.publishFruits('tap-remove');
      });
      const check = this.addCardButton(
        side ? actionX : stage.centerX + actionWidth / 2 + 6,
        side ? (stage.top + stage.bottom + actionHeight + gap) / 2 : actionY,
        actionWidth,
        actionHeight,
        'Conferir',
        '__check__',
        C.sun,
        'action'
      );
      check.removeAllListeners('pointerup');
      check.on('pointerup', () => {
        if (this.locked) return;
        const ok = this.selected === this.challenge.answer;
        this.submitResult(ok, {
          selected: this.selected,
          target: this.challenge.answer
        });
      });

      const state = {
        mode: 'counting',
        variant: 'fruit',
        familyId: 'quantities',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        selectedCount: this.selected,
        fruitStates: this.fruitSnapshot(),
        basketBounds: this.basketBounds,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        inputReady: false
      };
      // New interactive objects enter the InputPlugin on pre-update.
      // Wait for the first completed render before advertising input readiness.
      window.__APRINCAR_GAME_STATE__ = state;
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        if (window.__APRINCAR_GAME_STATE__ === state && this.scene.isActive() && !this.locked) {
          this.updateState({ inputReady: true });
        }
      });
    }

    positionCounter() {
      const canvas = this.game.canvas.getBoundingClientRect();
      const scaleX = canvas.width / this.scale.width;
      const scaleY = canvas.height / this.scale.height;
      this.counterBadge.style.left = (canvas.left + (this.basketBounds.left + this.basketBounds.width / 2) * scaleX) + 'px';
      this.counterBadge.style.top = (canvas.top + (this.basketBounds.top + 4) * scaleY) + 'px';
      this.counterBadge.style.height = (21 * scaleY) + 'px';
    }

    onViewportResize() {
      if (this.counterBadge?.isConnected) this.positionCounter();
    }

    recordEvidence(ok, metadata = {}) {
      return this.recordOutcome(ok ? 'success' : 'failure', {
        ...metadata, operation: this.challenge.operation,
        startCount: this.challenge.startCount, change: this.challenge.change
      }, { skillId: basketSkillFor(this.challenge) });
    }

    placeFruit(fruit) {
      if (fruit.container.getData('picked') !== true) {
        fruit.container.setData('picked', true);
        this.basket.push(fruit);
      }
      this.syncBasket();
    }

    removeFruit(fruit) {
      fruit.container.setData('picked', false);
      this.basket = this.basket.filter((item) => item !== fruit);
      this.restoreFruit(fruit);
      this.syncBasket();
    }

    restoreFruit(fruit) {
      fruit.container.x = fruit.homeX;
      fruit.container.y = fruit.homeY;
      fruit.container.setAlpha(1);
      fruit.container.setScale(1);
    }

    syncFruit(fruit) {
      if (fruit.container.getData('picked') === true) this.syncBasket();
      else this.restoreFruit(fruit);
    }

    syncBasket() {
      this.basket.forEach((fruit, index) => {
        const slot = this.basketSlots[index];
        fruit.container.x = slot.x;
        fruit.container.y = slot.y;
        fruit.container.setAlpha(1);
        const scale = Math.min(this.layout.portrait ? 0.74 : 0.82,
          (slot.width - 4) / fruit.visualSize, (slot.height - 5) / fruit.visualSize,
          ...(this.layout.portrait ? [] : [(slot.width - 2) / fruit.hitSize, (slot.height - 2) / fruit.hitSize]));
        fruit.container.setScale(scale);
      });
      this.selected = this.basket.length;
      this.counterBadge.textContent = 'Na cesta: ' + this.selected;
    }

    fruitSnapshot() {
      return this.fruits.map((fruit) => ({
        id: fruit.id,
        picked: fruit.container.getData('picked') === true,
        x: fruit.container.x,
        y: fruit.container.y,
        homeX: fruit.homeX,
        homeY: fruit.homeY,
        visualHeight: fruit.visualSize * fruit.container.scaleY,
        basketIndex: this.basket.indexOf(fruit)
      }));
    }

    publishFruits(lastGesture) {
      for (const fruit of this.fruits) {
        for (const target of this.testTargets) {
          if (
            target.value === fruit.id &&
            (target.kind === 'drag-source' || target.kind === 'toggle')
          ) {
            target.x = fruit.container.x;
            target.y = fruit.container.y;
            if (!this.layout.portrait) { target.w = fruit.hitSize * fruit.container.scaleX; target.h = fruit.hitSize * fruit.container.scaleY; }
          }
        }
      }

      this.updateState({
        targets: this.testTargets,
        selectedCount: this.selected,
        fruitStates: this.fruitSnapshot(),
        basketBounds: this.basketBounds,
        lastGesture,
        inputReady: !this.locked
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(FruitBasketScene));
})();
