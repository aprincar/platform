// Memória dos Bichos — Reserva dos Pares
(() => {
  const { FONT } = window.AprincarConstants;
  const ANIMAL_NAMES = { '🦕': 'dinossauro', '🐼': 'panda', '🦊': 'raposa', '🐯': 'tigre', '🐸': 'sapo',
    '🐙': 'polvo', '🐶': 'cachorro', '🐱': 'gato', '🦁': 'leão', '🐵': 'macaco' };

  class MemoryAnimalsScene extends window.AprincarBaseScene {
    async create() {
      // Some embedded browsers emit a window resize without Phaser's parent
      // observer notifying its scale manager. Synchronize it with the actual
      // game viewport; Phaser's resize event then lays out the current board.
      const syncViewport = () => {
        if (this.mobileFirst && window.innerWidth > 0 && window.innerHeight > 0) {
          this.scale.resize(window.innerWidth, window.innerHeight);
          // The base scene skips its game-specific relayout while the pause
          // dialog is open. The card objects remain stable, so resize them
          // behind the modal without changing focus or ending the round.
          if (this.roundPauseOpen) {
            this.layoutChrome();
            this.onViewportResize();
          }
        }
      };
      window.addEventListener('resize', syncViewport);
      const viewportObserver = new ResizeObserver(syncViewport);
      viewportObserver.observe(document.documentElement);
      this.events.once('shutdown', () => {
        window.removeEventListener('resize', syncViewport);
        viewportObserver.disconnect();
      });
      await super.create();
    }

    removeMemoryControls() {
      this.memoryControlObserver?.disconnect();
      this.memoryControls?.remove();
      this.memoryControls = null;
    }

    createMemoryControls() {
      const focused = this.memoryControls?.contains(document.activeElement);
      this.removeMemoryControls();
      const controls = document.createElement('div');
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', 'Cartas da memória');
      controls.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      const announcement = document.createElement('span');
      announcement.setAttribute('aria-live', 'polite');
      announcement.setAttribute('aria-atomic', 'true');
      announcement.setAttribute('data-memory-announcement', 'true');
      announcement.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      controls.append(announcement);
      this.memoryAnnouncement = announcement;
      document.body.append(controls);
      this.memoryControls = controls;
      this.memoryControlTargets = [];
      this.memoryControlObserver = new ResizeObserver(() => this.positionMemoryControls());
      this.memoryControlObserver.observe(this.game.canvas);
      if (!this.memoryCleanupRegistered) {
        this.memoryCleanupRegistered = true;
        this.events.once('shutdown', () => {
          this.removeMemoryControls();
          this.memoryCleanupRegistered = false;
        });
        this.events.once('destroy', () => this.removeMemoryControls());
      }
      return focused;
    }

    positionMemoryControls() {
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, width, height } of this.memoryControlTargets) {
        Object.assign(button.style, {
          left: `${rect.left + (x - width / 2) * sx}px`,
          top: `${rect.top + (y - height / 2) * sy}px`,
          width: `${width * sx}px`, height: `${height * sy}px`
        });
      }
    }

    addMemoryControl(cardContainer, index, card, x, y, width, height) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', `Carta ${index + 1}, fechada`);
      button.setAttribute('aria-pressed', 'false');
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:auto';
      button.addEventListener('focus', () => {
        button.style.outline = '3px solid #14213f';
        button.style.boxShadow = '0 0 0 6px #fff';
      });
      button.addEventListener('blur', () => {
        button.style.outline = '';
        button.style.boxShadow = '';
      });
      button.addEventListener('click', () => this.flipCard(cardContainer));
      this.memoryControls.append(button);
      this.memoryControlTargets.push({ button, x, y, width, height });
      cardContainer.setData('control', button);
      cardContainer.setData('number', index + 1);
      cardContainer.setData('accessibleValue', ANIMAL_NAMES[card.value] || card.value);
    }

    describeMemoryCard(cardContainer, state) {
      const button = cardContainer.getData('control');
      if (!button) return;
      const number = cardContainer.getData('number');
      const value = cardContainer.getData('accessibleValue');
      button.setAttribute('aria-label', state === 'fechada' ? `Carta ${number}, fechada` : `Carta ${number}, ${state}, ${value}`);
      button.setAttribute('aria-pressed', String(state !== 'fechada'));
      if (state === 'par encontrado') button.setAttribute('aria-disabled', 'true');
    }

    updateMemoryNavigation() {
      if (!this.memoryPrevious || !this.memoryNext) return;
      this.memoryPrevious.disabled = this.locked || this.memoryPage === 0;
      this.memoryNext.disabled = this.locked || this.memoryPage === this.memoryPageCount - 1;
      for (const button of [this.memoryPrevious, this.memoryNext]) {
        button.style.opacity = button.disabled ? '0.45' : '1';
        button.style.cursor = button.disabled ? 'default' : 'pointer';
      }
    }

    showMemoryPage(page, announce = true, force = false) {
      if ((!force && this.locked) || page < 0 || page >= this.memoryPageCount) return;
      this.memoryPage = page;
      const start = page * this.memoryPageSize;
      const end = Math.min(start + this.memoryPageSize, this.memoryCardViews.length);
      for (const [index, view] of this.memoryCardViews.entries()) {
        const visible = index >= start && index < end;
        view.container.setVisible(visible);
        view.hitZone.input.enabled = visible;
        view.button.hidden = !visible;
      }
      this.updateMemoryNavigation();
      this.updateState({ targets: this.memoryCardViews.slice(start, end).map(view => view.target), memoryPage: page + 1 });
      if (announce) {
        this.statusText.setText(`Cartas ${start + 1} a ${end} de ${this.memoryCardViews.length}`);
        this.gameFeedback?.removeAttribute('data-result');
        this.memoryCardViews[start]?.button.focus();
      }
    }

    addMemoryNavigation(layout) {
      if (this.memoryPageCount <= 1) return;
      const navY = layout.prompt.y + 18;
      const add = (label, symbol, x, delta) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', label);
        button.textContent = symbol;
        button.style.cssText = 'position:absolute;box-sizing:border-box;pointer-events:auto;border:2px solid #dce8f7;border-radius:12px;background:#fff;color:#1d4ed8;font:700 28px system-ui;cursor:pointer;padding:0';
        button.addEventListener('focus', () => {
          button.style.outline = '3px solid #14213f';
          button.style.boxShadow = '0 0 0 6px #fff';
        });
        button.addEventListener('blur', () => {
          button.style.outline = '';
          button.style.boxShadow = '';
        });
        button.addEventListener('click', () => this.showMemoryPage(this.memoryPage + delta));
        this.memoryControls.append(button);
        this.memoryControlTargets.push({ button, x, y: navY, width: 48, height: 48 });
        return button;
      };
      this.memoryPrevious = add('Cartas anteriores', '‹', layout.padding + 24, -1);
      this.memoryNext = add('Próximas cartas', '›', layout.width - layout.padding - 24, 1);
    }

    memoryGrid(layout, cards) {
      const stage = layout.stage;
      let cols;
      if (layout.portrait) {
        cols = cards.length <= 8 ? 2 : cards.length <= 12 ? 3 : 4;
      } else {
        cols = Math.min(5, Math.ceil(cards.length / 2));
      }

      // In short landscape, use a little of the otherwise reserved margin so
      // two rows of child-sized targets remain separate and on screen.
      const shortLandscape = layout.landscape && layout.height < 300;
      const gridTop = stage.top + (shortLandscape ? -8 : 8);
      const gridBottom = stage.bottom + (shortLandscape ? 8 : -8);
      const gridHeight = Math.max(layout.touchTarget, gridBottom - gridTop);
      const gapY = layout.portrait ? 10 : 12;
      const rowsThatFit = Math.max(1, Math.floor((gridHeight + gapY) / (layout.touchTarget + gapY)));
      this.memoryPageSize = Math.min(cards.length, cols * rowsThatFit);
      this.memoryPageCount = Math.ceil(cards.length / this.memoryPageSize);
      return window.AprincarLayout.grid(this.memoryPageSize, {
        left: stage.left,
        top: gridTop,
        width: stage.width,
        height: gridHeight
      }, {
        cols,
        gapX: layout.portrait ? 10 : 14,
        gapY
      });
    }

    onViewportResize() {
      // Keep the original challenge and live card objects: pending flip timers,
      // the currently open card and confirmed matches remain valid.
      if (!this.memoryCardViews?.length || !this.challenge) return;
      const focusedIndex = this.memoryCardViews.findIndex(view => view.button === document.activeElement);
      const navFocused = document.activeElement === this.memoryPrevious || document.activeElement === this.memoryNext;
      const anchor = focusedIndex >= 0 ? focusedIndex : this.memoryPage * this.memoryPageSize;
      const previous = this.memoryPrevious;
      const next = this.memoryNext;
      previous?.remove();
      next?.remove();
      this.memoryControlTargets = this.memoryControlTargets.filter(item => item.button !== previous && item.button !== next);
      this.memoryPrevious = null;
      this.memoryNext = null;
      const layout = this.layout;
      const grid = this.memoryGrid(layout, this.challenge.cards);
      this.memoryPage = Math.min(Math.floor(anchor / this.memoryPageSize), this.memoryPageCount - 1);
      for (const [index, view] of this.memoryCardViews.entries()) {
        const cell = grid.points[index % this.memoryPageSize];
        const width = window.AprincarLayout.clamp(cell.width * 0.88, layout.touchTarget, layout.portrait ? 128 : 132);
        const height = window.AprincarLayout.clamp(cell.height * 0.86, layout.touchTarget, layout.portrait ? 112 : 106);
        view.container.setPosition(cell.x, cell.y);
        // Redraw at the new size rather than stretching the original artwork.
        // The container's scale belongs to the active flip tween.
        view.backGfx.clear();
        view.backGfx.fillStyle(0x7c3aed, 1);
        view.backGfx.fillRoundedRect(-width / 2, -height / 2, width, height, 12);
        view.backGfx.lineStyle(3, 0xfbbf24, 0.85);
        view.backGfx.strokeRoundedRect(-width / 2, -height / 2, width, height, 12);
        view.frontGfx.clear();
        view.frontGfx.fillStyle(0xffffff, 1);
        view.frontGfx.fillRoundedRect(-width / 2, -height / 2, width, height, 12);
        view.frontGfx.lineStyle(3, 0x10b981, 0.85);
        view.frontGfx.strokeRoundedRect(-width / 2, -height / 2, width, height, 12);
        view.starIcon.setFontSize(`${Math.round(Math.min(width, height) * 0.42)}px`);
        view.valueText.setFontSize(`${Math.round(Math.min(width, height) * 0.40)}px`);
        view.hitZone.setSize(width, height);
        view.hitZone.input.hitArea.setSize(width, height);
        Object.assign(view.target, { x: cell.x, y: cell.y, w: width, h: height });
        Object.assign(view.controlTarget, { x: cell.x, y: cell.y, width, height });
      }
      this.addMemoryNavigation(layout);
      this.positionMemoryControls();
      this.showMemoryPage(this.memoryPage, false, true);
      this.updateState({ viewport: { width: layout.width, height: layout.height, portrait: layout.portrait } });
      if (navFocused) this.memoryCardViews[this.memoryPage * this.memoryPageSize]?.button.focus();
    }

    nextRound() {
      // A voluntary break pauses the Phaser scene, so the scale manager can
      // still contain the pre-rotation size when the child chooses Continue.
      // Synchronize before creating the next board and its controls.
      if (this.mobileFirst && window.innerWidth > 0 && window.innerHeight > 0) {
        this.scale.resize(window.innerWidth, window.innerHeight);
        this.layoutChrome();
      }
      const restoreFocus = this.createMemoryControls();
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateMemoryChallenge({ rng, seed, level: this.level });

      const layout = this.layout;
      const cards = this.challenge.cards || [];

      this.promptText.setText('Encontre todos os pares');
      this.memoryOpen = [];
      this.memoryMatched = 0;
      this.memoryMoves = 0;

      this.memoryPage = 0;
      this.memoryCardViews = [];
      this.memoryPrevious = null;
      this.memoryNext = null;
      const grid = this.memoryGrid(layout, cards);

      cards.forEach((card, index) => {
        const cell = grid.points[index % this.memoryPageSize];
        const cardWidth = window.AprincarLayout.clamp(
          cell.width * 0.88,
          layout.touchTarget,
          layout.portrait ? 128 : 132
        );
        const cardHeight = window.AprincarLayout.clamp(
          cell.height * 0.86,
          layout.touchTarget,
          layout.portrait ? 112 : 106
        );

        const cardContainer = this.add.container(cell.x, cell.y);

        const backGfx = this.add.graphics();
        backGfx.fillStyle(0x7c3aed, 1);
        backGfx.fillRoundedRect(
          -cardWidth / 2,
          -cardHeight / 2,
          cardWidth,
          cardHeight,
          12
        );
        backGfx.lineStyle(3, 0xfbbf24, 0.85);
        backGfx.strokeRoundedRect(
          -cardWidth / 2,
          -cardHeight / 2,
          cardWidth,
          cardHeight,
          12
        );

        const starIcon = this.add.text(0, 0, '★', {
          fontFamily: FONT,
          fontSize: `${Math.round(Math.min(cardWidth, cardHeight) * 0.42)}px`,
          fontStyle: 'bold',
          color: '#fbbf24'
        }).setOrigin(0.5);

        const frontGfx = this.add.graphics();
        frontGfx.fillStyle(0xffffff, 1);
        frontGfx.fillRoundedRect(
          -cardWidth / 2,
          -cardHeight / 2,
          cardWidth,
          cardHeight,
          12
        );
        frontGfx.lineStyle(3, 0x10b981, 0.85);
        frontGfx.strokeRoundedRect(
          -cardWidth / 2,
          -cardHeight / 2,
          cardWidth,
          cardHeight,
          12
        );

        const valueText = this.add.text(0, 0, card.value, {
          fontFamily: FONT,
          fontSize: `${Math.round(Math.min(cardWidth, cardHeight) * 0.40)}px`,
          fontStyle: 'bold',
          color: '#1e293b'
        }).setOrigin(0.5);

        frontGfx.setVisible(false);
        valueText.setVisible(false);

        const hitZone = this.add
          .rectangle(0, 0, cardWidth, cardHeight, 0xffffff, 0.001)
          .setInteractive({ useHandCursor: true });

        cardContainer.add([backGfx, starIcon, frontGfx, valueText, hitZone]);
        cardContainer.setData('card', card);
        cardContainer.setData('backGfx', backGfx);
        cardContainer.setData('starIcon', starIcon);
        cardContainer.setData('frontGfx', frontGfx);
        cardContainer.setData('valueText', valueText);
        this.roundGroup.add(cardContainer);

        this.target(
          card.id,
          cell.x,
          cell.y,
          cardWidth,
          cardHeight,
          'memory-card'
        );

        hitZone.on('pointerup', () => this.flipCard(cardContainer));
        this.addMemoryControl(cardContainer, index, card, cell.x, cell.y, cardWidth, cardHeight);
        this.memoryCardViews.push({ container: cardContainer, hitZone, button: cardContainer.getData('control'), target: this.testTargets[this.testTargets.length - 1], controlTarget: this.memoryControlTargets[this.memoryControlTargets.length - 1], backGfx, starIcon, frontGfx, valueText });
      });

      this.addMemoryNavigation(layout);
      this.positionMemoryControls();

      window.__APRINCAR_GAME_STATE__ = {
        mode: 'memory',
        variant: 'animals',
        familyId: 'logic',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        matchedPairs: 0,
        moves: 0,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        inputReady: true
      };
      this.showMemoryPage(0, false);
      if (restoreFocus) this.memoryCardViews[0]?.button.focus();
    }

    flipCard(cardContainer) {
      if (
        this.locked ||
        cardContainer.getData('matched') ||
        cardContainer.getData('open')
      ) {
        return;
      }

      // Reserve the card before starting the asynchronous flip. A quick
      // second tap on the same card must never form a pair with itself.
      cardContainer.setData('open', true);
      const backGfx = cardContainer.getData('backGfx');
      const starIcon = cardContainer.getData('starIcon');
      const frontGfx = cardContainer.getData('frontGfx');
      const valueText = cardContainer.getData('valueText');

      if (window.AprincarAudio) window.AprincarAudio.pop();

      this.tweens.add({
        targets: cardContainer,
        scaleX: 0,
        duration: 120,
        onComplete: () => {
          backGfx.setVisible(false);
          starIcon.setVisible(false);
          frontGfx.setVisible(true);
          valueText.setVisible(true);
          this.describeMemoryCard(cardContainer, 'aberta');
          this.memoryAnnouncement.textContent = `Carta ${cardContainer.getData('number')}: ${cardContainer.getData('accessibleValue')}.`;

          this.tweens.add({
            targets: cardContainer,
            scaleX: 1,
            duration: 120
          });
        }
      });

      this.memoryOpen.push(cardContainer);
      if (this.memoryOpen.length !== 2) {
        this.statusText.setText('Procure o par!');
        this.gameFeedback?.removeAttribute('data-result');
        return;
      }

      this.memoryMoves += 1;
      this.locked = true;
      this.updateMemoryNavigation();
      this.updateState({ inputReady: false, moves: this.memoryMoves });

      const [a, b] = this.memoryOpen;
      const same = a.getData('card').pairId === b.getData('card').pairId;
      const epoch = this.sceneEpoch;

      this.time.delayedCall(450, async () => {
        if (epoch !== this.sceneEpoch) return;
        if (same) {
          if (window.AprincarAudio) window.AprincarAudio.chime();
          a.setData('matched', true);
          b.setData('matched', true);
          this.describeMemoryCard(a, 'par encontrado');
          this.describeMemoryCard(b, 'par encontrado');
          this.memoryMatched += 1;
          if (this.memoryMatched < this.challenge.pairs) {
            this.statusText.setText('Par encontrado!');
            if (this.gameFeedback) this.gameFeedback.dataset.result = 'success';
          }
          this.updateState({
            matchedPairs: this.memoryMatched,
            moves: this.memoryMoves
          });

          if (this.memoryMatched === this.challenge.pairs) {
            this.locked = false;
            await this.submitResult(true, {
              moves: this.memoryMoves,
              pairs: this.challenge.pairs
            });
            return;
          }
        } else {
          this.statusText.setText('Tente outro par!');
          if (this.gameFeedback) this.gameFeedback.dataset.result = 'retry';
          for (const card of [a, b]) {
            this.tweens.add({
              targets: card,
              scaleX: 0,
              duration: 120,
              onComplete: () => {
                card.setData('open', false);
                this.describeMemoryCard(card, 'fechada');
                card.getData('frontGfx').setVisible(false);
                card.getData('valueText').setVisible(false);
                card.getData('backGfx').setVisible(true);
                card.getData('starIcon').setVisible(true);
                this.tweens.add({
                  targets: card,
                  scaleX: 1,
                  duration: 120
                });
              }
            });
          }

          this.updateState({
            lastResult: 'observed',
            moves: this.memoryMoves
          });
          try {
            await this.recordOutcome('observed', { memoryMismatch: true }, { independent: false, assistance: 'none' });
            if (epoch !== this.sceneEpoch) return;
          } catch (error) {
            if (epoch !== this.sceneEpoch) return;
            this.statusText.setText('Registro não confirmado. Saia e tente de novo.');
            if (this.gameFeedback) delete this.gameFeedback.dataset.result;
            this.updateState({ lastResult: 'error', evidenceStatus: 'unconfirmed', inputReady: false });
            console.warn('Aprincar result could not be confirmed', error);
            return;
          }
        }

        this.memoryOpen = [];
        this.locked = false;
        this.updateMemoryNavigation();
        this.updateState({ inputReady: true });
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(MemoryAnimalsScene));
})();
