// Caça às Letras — Caça ao Tesouro das Letras
(() => {
  const { C, FONT } = window.AprincarConstants;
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

    nextRound() {
      const restoreFocus = this.letterControls?.contains(document.activeElement);
      this.clearLetterControls();
      this.clearRound();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateLetterChallenge({ rng, seed, level: this.level });

      const layout = this.layout;
      const stage = layout.stage;
      const options = this.challenge.options || [];

      const controls = document.createElement('div');
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', 'Opções de letras e símbolos');
      controls.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      document.body.append(controls);
      this.letterControls = controls;
      this.letterControlTargets = [];
      this.letterControlObserver = new ResizeObserver(() => this.positionLetterControls());
      this.letterControlObserver.observe(this.game.canvas);
      if (!this.letterCleanupRegistered) {
        this.letterCleanupRegistered = true;
        this.events.once('shutdown', () => { this.clearLetterControls(); this.letterCleanupRegistered = false; });
        this.events.once('destroy', () => this.clearLetterControls());
      }

      this.promptText.setText(`Encontre a letra ${this.challenge.answer}`);

      const cols = window.AprincarLayout.columnsFor(
        options.length,
        layout,
        layout.portrait ? 2 : 4
      );
      const grid = window.AprincarLayout.grid(options.length, {
        left: stage.left,
        top: stage.top + 12,
        width: stage.width,
        height: Math.max(220, stage.height - 30)
      }, {
        cols,
        gapX: layout.portrait ? 14 : 24,
        gapY: layout.portrait ? 18 : 16
      });

      options.forEach((letter, index) => {
        const cell = grid.points[index];
        const color = BUBBLE_COLORS[index % BUBBLE_COLORS.length];
        const diameter = window.AprincarLayout.clamp(
          Math.min(cell.width, cell.height) * 0.62,
          layout.touchTarget,
          layout.portrait ? 92 : 108
        );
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
          fontFamily: FONT,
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
        button.setAttribute('aria-label', `Escolher ${letter}`);
        button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:50%;pointer-events:none';
        button.addEventListener('focus', () => { button.style.outline = '3px solid #14213f'; button.style.boxShadow = '0 0 0 6px #fff'; });
        button.addEventListener('blur', () => { button.style.outline = ''; button.style.boxShadow = ''; });
        button.addEventListener('click', () => this.choose(letter, bubbleContainer));
        controls.append(button);
        this.letterControlTargets.push({ button, x: cell.x, y: cell.y, size: hitSize });

        hitZone.on('pointerup', pointer => {
          if (this.locked || window.AprincarInputGestures.isCancelled(pointer)) return;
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
