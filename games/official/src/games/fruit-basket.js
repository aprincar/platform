// Cesta de Frutas — Feira da Cesta
(() => {
  const { C, FONT } = window.AprincarConstants;
  const FRUIT_TYPES = ['apple', 'banana', 'grape', 'orange', 'pear', 'strawberry', 'watermelon', 'pineapple', 'mango', 'kiwi'];
  const { isCancelled } = window.AprincarInputGestures;

  // Phaser sends pointerup to the object under the release. A fruit dragged
  // over a control must never activate it. Native buttons have no pointer.
  function bindBasketAction(control, activate) {
    const presses = new WeakMap();
    control.removeAllListeners('pointerup');
    control.on('pointerdown', pointer => {
      if (pointer.primaryDown) presses.set(pointer, pointer.downTime);
    });
    control.on('pointerup', pointer => {
      if (!pointer) return activate();
      const pressedHere = presses.has(pointer) && presses.get(pointer) === pointer.downTime;
      presses.delete(pointer);
      if (pressedHere && !isCancelled(pointer) && (pointer.wasTouch || pointer.button === 0)) activate();
    });
  }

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
      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateBasketChallenge({ rng, seed, level: this.level });
      this.bankPage = 0;
      this.basketPage = 0;
      this.renderBasket();
    }

    // `kept` is the collection in progress when the screen turned.
    renderBasket(kept) {
      this.counterBadge?.remove();
      const focused = this.controls?.contains(document.activeElement)
        ? [...this.controlButtons].find(([, button]) => button === document.activeElement)?.[0] : null;
      this.controls?.remove();
      this.controlsReady = false;
      this.levelText.setText(`Fase ${this.level}`);

      const layout = this.renderedLayout = this.layout;
      const stage = layout.stage;

      this.selected = 0;
      this.basket = [];
      this.moves = null;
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

      // Two fruits at a time when a row of them would be too small for a finger.
      const cell = fruitGrid.points[0];
      this.compactPages = side && (actualHeight < 130 || Math.min(cell.width, cell.height) < 50);
      this.compactAreas = { bank: { left: fruitArea.left, width: fruitArea.width }, basket: { left: this.basketBounds.left, width: basketWidth }, y: stage.bottom - 25 };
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
        const visualSize = this.compactPages ? 38 : side ? Math.min(62, Math.max(24, Math.min(cell.width, cell.height) * 0.70)) : window.AprincarLayout.clamp(
          Math.min(cell.width, cell.height) * 0.64,
          46,
          layout.portrait ? 62 : 70
        );
        const hitSize = this.compactPages ? 48 : side ? Math.min(Math.max(layout.touchTarget, visualSize + 10), cell.width - 2, cell.height - 2) : Math.max(layout.touchTarget, visualSize + 10);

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
            } else if (fruitContainer.getData('picked') === true &&
              pointer.x >= fruitArea.left && pointer.x <= fruitArea.left + fruitArea.width &&
              pointer.y >= fruitArea.top && pointer.y <= fruitArea.top + fruitArea.height) {
              this.removeFruit(fruit);
              if (window.AprincarAudio) window.AprincarAudio.pop();
            } else {
              this.syncFruit(fruit);
            }

            this.publishFruits('drag');
          },
          onTap: (pointer) => {
            if (this.locked || isCancelled(pointer)) return;
            this.toggleFruit(fruit, basketContainer);
          }
        });
      }

      // The initial collection is genuine: the same fruit pieces can be moved
      // or taken back, not merely a number painted onto an empty basket.
      const collected = kept ? kept.ids.map(id => this.fruits.find(fruit => fruit.id === id))
        : this.fruits.slice(0, this.challenge.startCount);
      for (const fruit of collected) this.placeFruit(fruit);
      this.moves = kept?.moves ?? { added: 0, removed: 0 };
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
      bindBasketAction(remove, () => {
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
      bindBasketAction(check, () => {
        if (this.locked) return;
        this.checkCollection();
      });

      this.makeControls(basketContainer, remove, check);
      this.controlsReady = true;
      this.renderControls();
      // A solved round replaces every button. Do not send the keyboard back to the page.
      if (focused) (kept && this.controlButtons.get(focused) || this.controlButtons.values().next().value)?.focus({ preventScroll: true });

      const state = {
        ...(kept ? window.__APRINCAR_GAME_STATE__ : {}),
        mode: 'counting',
        variant: 'fruit',
        familyId: 'quantities',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.visibleTargets(),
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

    visibleTargets() {
      if (!this.controlsReady || !this.compactPages) return this.testTargets;
      return this.testTargets.filter(target => !target.value.startsWith?.('fruit-') || this.visibleFruit.has(target.value));
    }

    // The fruits are painted on a canvas. Native buttons over them give the
    // keyboard and assistive technology the same actions as a touch.
    makeControls(basketContainer, remove, check) {
      this.controls = document.createElement('div');
      this.controls.setAttribute('role', 'group');
      this.controls.setAttribute('aria-label', 'Controles da cesta');
      document.body.append(this.controls);
      this.controlButtons = new Map();
      this.controlActions = { remove, check, basketContainer };
      if (!this.controlCleanupRegistered) {
        this.controlCleanupRegistered = true;
        const cleanup = () => { this.controls?.remove(); this.controlCleanupRegistered = false; };
        this.events.once('shutdown', cleanup);
        this.events.once('destroy', cleanup);
      }
      this.compactArrows = [];
      if (this.compactPages) this.makeCompactPages();
    }

    makeCompactPages() {
      this.compactPageLabels = {};
      for (const collection of ['bank', 'basket']) {
        const area = this.compactAreas[collection];
        const pageLabel = this.add.text(area.left + area.width / 2, this.compactAreas.y - 32, '', {
          fontFamily: FONT, fontSize: '14px', color: C.ink, backgroundColor: '#ffffff'
        }).setOrigin(0.5);
        this.roundGroup.add(pageLabel);
        this.compactPageLabels[collection] = pageLabel;
        for (const direction of [-1, 1]) {
          const x = direction < 0 ? area.left + 24 : area.left + area.width - 24;
          const y = this.compactAreas.y;
          const box = this.add.rectangle(x, y, 48, 48, C.white, 1).setStrokeStyle(2, 0xdce8f7).setInteractive();
          const text = this.add.text(x, y, direction < 0 ? '‹' : '›', {
            fontFamily: FONT, fontSize: '32px', color: C.ink
          }).setOrigin(0.5);
          this.roundGroup.add([box, text]);
          const label = `${collection === 'bank' ? 'Frutas disponíveis' : 'Frutas na cesta'}: página ${direction < 0 ? 'anterior' : 'seguinte'}`;
          const turn = () => {
            if (this.locked) return;
            const key = collection === 'bank' ? 'bankPage' : 'basketPage';
            const count = collection === 'bank' ? this.fruits.length - this.basket.length : this.basket.length;
            this[key] = Phaser.Math.Clamp(this[key] + direction, 0, Math.max(0, Math.ceil(count / 2) - 1));
            this.publishFruits('page');
          };
          box.on('pointerup', pointer => { if (!isCancelled(pointer)) turn(); });
          this.target(label, x, y, 48, 48, 'page');
          this.compactArrows.push({ key: `${collection}-${direction}`, x, y, label, turn, box, text, collection, direction });
        }
      }
    }

    layoutCompactPages() {
      const groups = { bank: this.fruits.filter(f => f.container.getData('picked') !== true), basket: this.basket };
      this.visibleFruit = new Set();
      for (const collection of ['bank', 'basket']) {
        const pageKey = collection === 'bank' ? 'bankPage' : 'basketPage';
        this[pageKey] = Math.min(this[pageKey], Math.max(0, Math.ceil(groups[collection].length / 2) - 1));
        const visible = groups[collection].slice(this[pageKey] * 2, this[pageKey] * 2 + 2);
        this.compactPageLabels[collection].setText(`Página ${this[pageKey] + 1} de ${Math.max(1, Math.ceil(groups[collection].length / 2))}`);
        visible.forEach((fruit, index) => {
          fruit.container.setPosition(this.compactAreas[collection].left + 72 + index * 48, this.compactAreas.y);
          fruit.container.setScale(1);
          if (collection === 'bank') {
            fruit.homeX = fruit.container.x;
            fruit.homeY = fruit.container.y;
          }
          this.visibleFruit.add(fruit.id);
        });
      }
      for (const fruit of this.fruits) {
        const visible = this.visibleFruit.has(fruit.id);
        fruit.container.setVisible(visible);
        if (fruit.container.input) fruit.container.input.enabled = visible;
        for (const target of this.testTargets.filter(t => t.value === fruit.id)) {
          target.x = fruit.container.x; target.y = fruit.container.y; target.w = 48; target.h = 48;
        }
      }
      return groups;
    }

    renderControls() {
      const groups = this.compactPages ? this.layoutCompactPages() : null;
      const entries = [];
      for (const fruit of this.fruits.filter(f => !groups || this.visibleFruit.has(f.id))) {
        const picked = fruit.container.getData('picked') === true;
        const size = groups ? 48 : fruit.hitSize * fruit.container.scaleX;
        entries.push({ key: fruit.id, x: fruit.container.x, y: fruit.container.y, w: size, h: size,
          label: `${picked ? 'Retirar' : 'Colocar'} fruta ${Number(fruit.id.split('-')[1])}`,
          activate: () => { if (!this.locked) this.toggleFruit(fruit, this.controlActions.basketContainer); } });
      }
      for (const arrow of this.compactArrows) {
        const page = arrow.collection === 'bank' ? this.bankPage : this.basketPage;
        const pages = Math.max(1, Math.ceil(groups[arrow.collection].length / 2));
        const disabled = arrow.direction < 0 ? page === 0 : page === pages - 1;
        arrow.box.setAlpha(disabled ? 0.55 : 1); arrow.text.setAlpha(disabled ? 0.55 : 1);
        entries.push({ key: arrow.key, x: arrow.x, y: arrow.y, w: 48, h: 48,
          label: `${arrow.label}, página ${page + 1} de ${pages}`, activate: arrow.turn, disabled });
      }
      for (const [label, control] of [['Retirar', this.controlActions.remove], ['Conferir', this.controlActions.check]]) {
        const target = this.testTargets.find(t => t.kind === 'action' && t.value === label);
        entries.push({ key: label, ...target, label, activate: () => control.emit('pointerup') });
      }
      const canvas = this.game.canvas.getBoundingClientRect();
      const sx = canvas.width / this.scale.width, sy = canvas.height / this.scale.height;
      const keys = new Set(entries.map(e => e.key));
      for (const [key, button] of this.controlButtons) if (!keys.has(key)) { button.remove(); this.controlButtons.delete(key); }
      for (const entry of entries) {
        let button = this.controlButtons.get(entry.key);
        if (!button) {
          button = document.createElement('button'); button.type = 'button';
          button.style.cssText = 'position:fixed;z-index:5;opacity:0;pointer-events:none;background:transparent;border:0;outline:3px solid #14213f;outline-offset:-3px;';
          button.addEventListener('focus', () => { button.style.opacity = '1'; });
          button.addEventListener('blur', () => { button.style.opacity = '0'; });
          button.addEventListener('click', () => button.activate());
          this.controls.append(button); this.controlButtons.set(entry.key, button);
        }
        button.activate = () => { if (!entry.disabled) entry.activate(); };
        button.setAttribute('aria-label', entry.label);
        if (entry.disabled) button.setAttribute('aria-disabled', 'true');
        else button.removeAttribute('aria-disabled');
        button.style.left = `${canvas.left + (entry.x - entry.w / 2) * sx}px`;
        button.style.top = `${canvas.top + (entry.y - entry.h / 2) * sy}px`;
        button.style.width = `${entry.w * sx}px`; button.style.height = `${entry.h * sy}px`;
      }
    }

    toggleFruit(fruit, basketContainer) {
      const fruitContainer = fruit.container;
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

    positionCounter() {
      const canvas = this.game.canvas.getBoundingClientRect();
      const scaleX = canvas.width / this.scale.width;
      const scaleY = canvas.height / this.scale.height;
      this.counterBadge.style.left = (canvas.left + (this.basketBounds.left + this.basketBounds.width / 2) * scaleX) + 'px';
      this.counterBadge.style.top = (canvas.top + (this.basketBounds.top + 4) * scaleY) + 'px';
      this.counterBadge.style.height = (21 * scaleY) + 'px';
    }

    onViewportResize() {
      if (!this.challenge || !this.roundGroup || !this.controlsReady) return;
      if (this.renderedLayout.width === this.layout.width && this.renderedLayout.height === this.layout.height) {
        this.positionCounter();
        this.renderControls();
        return;
      }
      // Same round on a new screen: keep the fruits collected, the moves, the
      // attempts, a pending answer and its message. Only a drag in progress ends.
      const kept = { ids: this.basket.map(fruit => fruit.id), moves: this.moves };
      for (const event of ['dragstart', 'drag', 'dragend']) this.input.off(event);
      this.tweens.killTweensOf(this.roundGroup.list);
      this.roundGroup.destroy(true);
      this.roundGroup = this.add.container(0, 0);
      this.testTargets = [];
      this.layout = window.AprincarLayout.metrics(this);
      this.renderBasket(kept);
    }

    checkCollection() {
      const { startCount, operation, change, answer } = this.challenge;
      const delta = this.moves.added - this.moves.removed;
      const ok = this.selected === answer && this.selected === startCount + delta &&
        delta === (operation === 'subtract' ? -change : change);
      return this.submitResult(ok, {
        selected: this.selected,
        target: this.challenge.answer
      }, { retryMessage: 'Conte de novo as frutas da cesta.' });
    }

    recordEvidence(ok, metadata = {}) {
      return this.recordOutcome(ok ? 'success' : 'failure', {
        ...metadata, operation: this.challenge.operation,
        startCount: this.challenge.startCount, change: this.challenge.change
      }, {
        skillId: basketSkillFor(this.challenge),
        // Reaching the target after reversing direction is valid practice,
        // but does not demonstrate independent execution of the operation.
        independent: (this.challenge.operation === 'add' && this.moves.removed > 0) ||
          (this.challenge.operation === 'subtract' && this.moves.added > 0) ? false : undefined
      });
    }

    placeFruit(fruit) {
      if (fruit.container.getData('picked') !== true) {
        fruit.container.setData('picked', true);
        this.basket.push(fruit);
        if (this.moves) this.moves.added++;
      }
      this.syncBasket();
    }

    removeFruit(fruit) {
      if (fruit.container.getData('picked') !== true) return;
      this.moves.removed++;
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
      if (!this.compactPages) this.basket.forEach((fruit, index) => {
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
      if (this.controlsReady) this.renderControls();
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
      if (this.controlsReady) this.renderControls();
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
        targets: this.visibleTargets(),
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
