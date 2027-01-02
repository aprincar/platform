// Caça às Letras — Caça ao Tesouro das Letras
(() => {
  const { C, FONT } = window.AprincarConstants;
  const SYMBOL_NAMES = { '▲': 'triângulo', '■': 'quadrado', '★': 'estrela', '◆': 'losango' };
  const BUBBLE_COLORS = [C.purple, C.coral, C.sun, C.leaf, C.sky];

  class LetterHuntScene extends window.AprincarBaseScene {
    clearLetterControls() {
      this.letterControlObserver?.disconnect();
      this.letterControls?.remove();
      this.letterControls = null;
    }

    positionLetterControls() {
      const rect = this.game.canvas.getBoundingClientRect();
      const sx = rect.width / this.scale.gameSize.width;
      const sy = rect.height / this.scale.gameSize.height;
      for (const { button, x, y, size } of this.letterControlTargets) {
        Object.assign(button.style, {
          left: `${rect.left + (x - size / 2) * sx}px`, top: `${rect.top + (y - size / 2) * sy}px`,
          width: `${size * sx}px`, height: `${size * sy}px`
        });
      }
    }

    letterCells(count) {
      const { stage, portrait, touchTarget } = this.layout;
      const width = Math.min(840, stage.width);
      const height = Math.min(540, stage.bottom - stage.top);
      const compact = height < 2 * touchTarget + 36;
      const cols = compact && width >= count * (touchTarget + 8)
        ? count : portrait && width < 560 ? 2 : count === 6 ? 3 : count;
      const grid = window.AprincarLayout.grid(count, {
        left: stage.left + (stage.width - width) / 2,
        top: stage.top + (stage.bottom - stage.top - height) / 2,
        width, height
      }, { cols, gapX: compact ? 8 : 14, gapY: compact ? 8 : 16 });
      return grid.points.map(cell => ({
        ...cell,
        diameter: window.AprincarLayout.clamp(
          Math.min(cell.width, cell.height) * 0.72, touchTarget, portrait ? 92 : 108
        )
      }));
    }

    onViewportResize() {
      if (!this.letterControls || !this.letterControlTargets.length) return;
      const cells = this.letterCells(this.letterControlTargets.length);
      for (const [index, item] of this.letterControlTargets.entries()) {
        const { x, y, diameter } = cells[index];
        item.bubbleContainer.setPosition(x, y).setScale(diameter / item.diameter);
        Object.assign(item, { x, y, size: diameter });
        Object.assign(this.testTargets[index], { x, y, w: diameter, h: diameter });
      }
      this.positionLetterControls();
      if (this.roundAssistanceHint?.active) {
        this.tweens.killTweensOf(this.roundAssistanceHint);
        this.roundAssistanceHint.destroy();
        this.roundAssistanceHint = null;
        this.showRoundAssistance();
      }
      const { width, height, portrait } = this.layout;
      this.updateState({ viewport: { width, height, portrait }, targets: this.testTargets });
    }

    nextRound() {
      const restoreFocus = this.letterControls?.contains(document.activeElement);
      this.clearLetterControls();
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateLetterChallenge({ rng, seed, level: this.level });

      const layout = this.layout;
      const options = this.challenge.options || [];

      const controls = document.createElement('div');
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', 'Opções de letras e símbolos');
      controls.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      document.body.append(controls);
      this.letterControls = controls;
      this.letterControlTargets = [];
      const parent = this.game.canvas.parentElement;
      this.letterControlObserver = new ResizeObserver(() => {
        // Some rotations resize only the iframe. Keep the scene's targets and
        // keyboard controls in the same coordinate system, including on pause.
        if (parent?.clientWidth && parent.clientHeight &&
            (parent.clientWidth !== this.scale.width || parent.clientHeight !== this.scale.height)) {
          this.scale.resize(parent.clientWidth, parent.clientHeight);
          if (this.roundPauseOpen) {
            this.layoutChrome();
            this.onViewportResize();
          }
        }
        this.positionLetterControls();
      });
      this.letterControlObserver.observe(this.game.canvas);
      if (parent) this.letterControlObserver.observe(parent);
      if (!this.letterCleanupRegistered) {
        this.letterCleanupRegistered = true;
        this.events.once('shutdown', () => { this.clearLetterControls(); this.letterCleanupRegistered = false; });
        this.events.once('destroy', () => this.clearLetterControls());
      }

      this.promptText.setText(`Encontre a letra ${this.challenge.answer}`);

      const cells = this.letterCells(options.length);
      options.forEach((letter, index) => {
        const cell = cells[index];
        const color = BUBBLE_COLORS[index % BUBBLE_COLORS.length];
        const diameter = cell.diameter;
        const radius = diameter / 2;

        const bubbleContainer = this.add.container(cell.x, cell.y);
        const bubbleGfx = this.add.graphics();
        window.AprincarVectorArt.drawBubble(
          bubbleGfx,
          0,
          0,
          radius,
          color
        );

        const letterText = this.add.text(0, 0, letter, {
          fontFamily: this.challenge.typeface === 'serif' ? 'Georgia, "Times New Roman", serif' : FONT,
          fontSize: `${Math.round(diameter * 0.48)}px`,
          fontStyle: 'bold',
          color: '#1e293b'
        }).setOrigin(0.5);

        const hitZone = this.add
          .circle(0, 0, Math.max(radius, layout.touchTarget / 2), 0xffffff, 0.001)
          .setInteractive({ useHandCursor: true });

        bubbleContainer.add([bubbleGfx, letterText, hitZone]);
        this.roundGroup.add(bubbleContainer);

        const hitSize = Math.max(diameter, layout.touchTarget);
        this.target(letter, cell.x, cell.y, hitSize, hitSize, 'choice');
        const button = document.createElement('button');
        button.type = 'button';
        const spoken = SYMBOL_NAMES[letter] ? `símbolo ${SYMBOL_NAMES[letter]}` : letter;
        button.setAttribute('aria-label', `Escolher ${spoken}`);
        button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:50%;pointer-events:none';
        button.addEventListener('focus', () => { button.style.outline = '3px solid #14213f'; button.style.boxShadow = '0 0 0 6px #fff'; });
        button.addEventListener('blur', () => { button.style.outline = ''; button.style.boxShadow = ''; });
        button.addEventListener('click', () => this.choose(letter, bubbleContainer));
        controls.append(button);
        this.letterControlTargets.push({ button, x: cell.x, y: cell.y, size: hitSize, diameter, bubbleContainer });

        // Phaser dispatches pointerup to the object under the release, even
        // when the gesture began elsewhere. Only a press on this option may
        // select it; leaving the option cancels that press.
        const presses = new WeakMap();
        hitZone.on('pointerdown', pointer => {
          if (!this.locked && pointer.primaryDown) presses.set(pointer, pointer.downTime);
        });
        hitZone.on('pointerout', pointer => presses.delete(pointer));
        hitZone.on('pointerup', pointer => {
          const pressedHere = presses.has(pointer) && presses.get(pointer) === pointer.downTime;
          presses.delete(pointer);
          if (!pressedHere || this.locked || window.AprincarInputGestures.isCancelled(pointer) ||
              (!pointer.wasTouch && pointer.button !== 0)) return;
          if (window.AprincarAudio) window.AprincarAudio.pop();
          this.choose(letter, bubbleContainer);
        });
      });

      this.positionLetterControls();
      if (restoreFocus) this.letterControlTargets[0]?.button.focus();

      window.__APRINCAR_GAME_STATE__ = {
        mode: 'letter',
        variant: 'hunt',
        familyId: 'literacy',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        attempts: this.attempts,
        inputReady: true
      };
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(LetterHuntScene));
})();
