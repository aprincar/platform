// Conte os Bichos — Safari dos Bichos
(() => {
  const { C, FONT } = window.AprincarConstants;
  const ANIMAL_TYPES = ['lion', 'elephant', 'monkey', 'giraffe', 'panda'];

  class CountingAnimalsScene extends window.AprincarBaseScene {
    // Keep the original canvas input and game rules; native buttons provide
    // focus and keyboard/assistive-technology activation of the same actions.
    createRoundControls() {
      const restoreFocus = this.controls?.contains(document.activeElement);
      this.removeRoundControls();
      const controls = document.createElement('div');
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', `Fase ${this.level}. Conte os bichos. Quantos tem aqui?`);
      controls.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      const status = document.createElement('div');
      status.setAttribute('role', 'status');
      status.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      status.textContent = 'Bichos contados: 0';
      controls.append(status);
      document.body.append(controls);
      this.controls = controls;
      this.countStatus = status;
      this.controlTargets = [];
      const resize = () => this.positionControls();
      this.controlObserver = new ResizeObserver(resize);
      this.controlObserver.observe(this.game.canvas);
      if (!this.controlCleanupRegistered) {
        this.controlCleanupRegistered = true;
        this.events.once('shutdown', () => {
          this.removeRoundControls();
          this.controlCleanupRegistered = false;
        });
        this.events.once('destroy', () => this.removeRoundControls());
      }
      return restoreFocus;
    }

    removeRoundControls() {
      this.controlObserver?.disconnect();
      this.controls?.remove();
      this.controls = null;
      this.countStatus = null;
      this.controlTargets = [];
    }

    addRoundControl(label, x, y, width, height, activate, pressed) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
      button.style.cssText = 'position:absolute;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:none';
      button.addEventListener('focus', () => {
        button.style.outline = '3px solid #14213f';
        button.style.boxShadow = '0 0 0 6px #fff';
      });
      button.addEventListener('blur', () => {
        button.style.outline = '';
        button.style.boxShadow = '';
      });
      button.addEventListener('click', activate);
      this.controls.append(button);
      this.controlTargets.push({ button, x, y, width, height });
      return button;
    }

    positionControls() {
      const rect = this.game.canvas.getBoundingClientRect();
      const size = this.scale.gameSize;
      const sx = rect.width / size.width;
      const sy = rect.height / size.height;
      for (const { button, x, y, width, height } of this.controlTargets) {
        Object.assign(button.style, {
          left: `${rect.left + (x - width / 2) * sx}px`,
          top: `${rect.top + (y - height / 2) * sy}px`,
          width: `${width * sx}px`,
          height: `${height * sy}px`
        });
      }
    }

    async submitResult(ok, metadata = {}) {
      if (this.locked) return;
      await super.submitResult(ok, metadata);
      if (this.countStatus) {
        this.countStatus.textContent = ok
          ? 'Muito bem! Próxima fase.'
          : `Tente outra vez. Bichos contados: ${this.tappedAnimals}`;
      }
    }

    nextRound() {
      this.clearRound();
      const restoreFocus = this.createRoundControls();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateCountingChallenge({
        rng,
        seed,
        level: this.level,
        theme: 'animals'
      });

      const layout = this.layout;
      const stage = layout.stage;
      const items = this.challenge.items || [];
      const count = items.length;
      const animalType = ANIMAL_TYPES[(this.level - 1) % ANIMAL_TYPES.length];

      this.tappedAnimals = 0;
      this.promptText.setText('Toque nos bichos. Quantos são?');

      const choiceHeight = Math.max(layout.touchTarget, 58);
      const choiceTop = stage.bottom - choiceHeight - 8;
      const animalArea = {
        left: stage.left,
        top: stage.top + 8,
        width: stage.width,
        height: Math.max(180, choiceTop - stage.top - 24),
      };

      const savannaBg = this.add.graphics();
      savannaBg.fillStyle(0xfffbeb, 1);
      savannaBg.fillRoundedRect(
        animalArea.left,
        animalArea.top,
        animalArea.width,
        animalArea.height,
        20
      );
      savannaBg.lineStyle(2, 0xf7d86b, 0.8);
      savannaBg.strokeRoundedRect(
        animalArea.left,
        animalArea.top,
        animalArea.width,
        animalArea.height,
        20
      );
      this.roundGroup.add(savannaBg);

      const cols = window.AprincarLayout.columnsFor(
        count,
        layout,
        layout.portrait ? 4 : 5
      );
      const grid = window.AprincarLayout.grid(count, animalArea, {
        cols,
        gapX: layout.portrait ? 8 : 14,
        gapY: layout.portrait ? 8 : 12
      });

      items.forEach((_, index) => {
        const cell = grid.points[index];
        const visualSize = window.AprincarLayout.clamp(
          Math.min(cell.width, cell.height) * 0.72,
          52,
          layout.portrait ? (count <= 3 ? 108 : 76) : 88
        );
        const hitSize = Math.max(layout.touchTarget, visualSize + 10);

        const animalContainer = this.add.container(cell.x, cell.y);
        const animalGfx = this.add.graphics();
        window.AprincarVectorArt.drawAnimal(
          animalGfx,
          animalType,
          0,
          0,
          visualSize
        );

        const hitZone = this.add
          .circle(0, 0, hitSize / 2, 0xffffff, 0.001)
          .setInteractive({ useHandCursor: true });

        animalContainer.add([animalGfx, hitZone]);
        this.roundGroup.add(animalContainer);
        this.target(
          `animal-${index + 1}`,
          cell.x,
          cell.y,
          hitSize,
          hitSize,
          'animal'
        );

        this.tweens.add({
          targets: animalContainer,
          scaleY: 1.045,
          duration: 900 + (index % 3) * 150,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });

        const countAnimal = () => {
          if (this.locked) return;

          if (!animalContainer.getData('counted')) {
            animalContainer.setData('counted', true);
            this.tappedAnimals += 1;
            button.setAttribute('aria-pressed', 'true');
            this.countStatus.textContent = `Bichos contados: ${this.tappedAnimals}`;

            const badge = this.add.text(
              cell.x + visualSize * 0.28,
              cell.y - visualSize * 0.34,
              String(this.tappedAnimals),
              {
                fontFamily: FONT,
                fontSize: layout.portrait ? '17px' : '20px',
                fontStyle: 'bold',
                color: '#166534',
                backgroundColor: '#dcfce7',
                padding: { x: 5, y: 3 }
              }
            ).setOrigin(0.5);

            this.roundGroup.add(badge);
            this.updateState({
              tappedAnimals: this.tappedAnimals,
              lastGesture: 'tap-animal'
            });
          }

          if (window.AprincarAudio) window.AprincarAudio.pop();
          this.tweens.add({
            targets: animalContainer,
            scale: 1.18,
            duration: 120,
            yoyo: true,
            ease: 'Back.easeOut'
          });
        };
        const button = this.addRoundControl(
          'Contar bicho', cell.x, cell.y, hitSize, hitSize, countAnimal, false
        );
        hitZone.on('pointerdown', countAnimal);
      });

      const options = this.challenge.options || [count];
      const choiceBounds = {
        left: stage.left,
        top: choiceTop,
        width: stage.width,
        height: choiceHeight
      };
      const choices = window.AprincarLayout.row(options.length, choiceBounds, {
        gap: layout.portrait ? 8 : 14,
        minWidth: layout.touchTarget,
        maxWidth: layout.portrait ? 82 : 108
      });

      options.forEach((value, index) => {
        const slot = choices[index];
        const box = this.addCardButton(
          slot.x,
          slot.y,
          slot.width,
          choiceHeight,
          String(value),
          value,
          C.white,
          'choice'
        );
        this.addRoundControl(
          `Resposta: ${value}`, slot.x, slot.y, box.width, box.height,
          () => this.choose(value, box)
        );
      });
      this.positionControls();
      if (restoreFocus) this.controlTargets[0]?.button.focus({ preventScroll: true });

      window.__APRINCAR_GAME_STATE__ = {
        mode: 'counting',
        variant: 'animals',
        familyId: 'quantities',
        objective: window.APRINCAR_GAME_CONFIG.objective,
        level: this.level,
        challenge: this.challenge,
        targets: this.testTargets,
        viewport: {
          width: layout.width,
          height: layout.height,
          portrait: layout.portrait
        },
        tappedAnimals: this.tappedAnimals,
        attempts: this.attempts,
        inputReady: true
      };
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(CountingAnimalsScene));
})();
