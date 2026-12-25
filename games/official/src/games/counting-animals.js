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
        if (this.challenge?.type === 'comparison') {
          const [left, right] = this.challenge.groups;
          const message = ok
            ? left.count === right.count ? 'Isso! Quantidades iguais.' : 'Isso! Você comparou os grupos.'
            : 'Conte os bichos de cada grupo.';
          this.statusText.setText(message);
          this.countStatus.textContent = message;
          return;
        }
        this.countStatus.textContent = ok
          ? 'Muito bem! Próxima fase.'
          : `Tente outra vez. Bichos contados: ${this.tappedAnimals}`;
      }
    }

    async recordEvidence(ok, metadata = {}) {
      if (this.challenge?.type !== 'comparison') return super.recordEvidence(ok, metadata);
      return this.recordOutcome(ok ? 'success' : 'failure', {
        ...metadata,
        relation: this.challenge.relation,
        firstCount: this.challenge.groups[0].count,
        secondCount: this.challenge.groups[1].count
      }, {skillId: animalSkillFor(this.challenge)});
    }

    publishRound(state) {
      // InputPlugin registers newly interactive canvas objects on pre-update.
      // Publishing readiness before the first completed frame can lose a tap.
      state.inputReady = false;
      window.__APRINCAR_GAME_STATE__ = state;
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        if (window.__APRINCAR_GAME_STATE__ === state && this.scene.isActive() && !this.locked) {
          this.updateState({ inputReady: true });
        }
      });
    }

    comparisonRound(restoreFocus) {
      const {layout, challenge} = this;
      const {stage} = layout;
      const relation = challenge.relation === 'more' ? 'mais' : 'menos';
      this.promptText.setText(`Qual grupo tem ${relation} bichos? Ou são iguais?`);
      this.controls.setAttribute('aria-label', `Fase ${this.level}. Compare os grupos: ${relation} bichos ou mesma quantidade.`);
      this.countStatus.textContent = 'Escolha um grupo ou mesma quantidade.';
      const gap = 10;
      const stacked = layout.portrait;
      const actionHeight = Math.max(52, layout.touchTarget);
      const available = stage.bottom - stage.top - actionHeight - 26;
      const compact = !stacked && available < 100;
      const equalWidth = compact ? 90 : 150;
      const collectionWidth = stage.width - (compact ? equalWidth + gap : 0);
      const width = stacked ? Math.min(430, stage.width) : Math.min(340, (collectionWidth - gap) / 2);
      const panelHeight = stacked
        ? Math.min(150, (available - gap) / 2)
        : Math.min(230, compact ? stage.bottom - stage.top - 16 : available);
      const blockHeight = stacked ? panelHeight * 2 + gap : panelHeight;
      const center = compact ? stage.left + collectionWidth / 2 : stage.centerX;
      const top = stage.top + 8 + Math.max(0, (available - blockHeight) / 2);
      const maxCols = stacked ? 5 : 3;
      const baseSize = Math.min(88, (width - 20) / (1 + (maxCols - 1) * 1.42), (panelHeight - 14) / (stacked ? 1.1 : 2.35));
      const animalType = ANIMAL_TYPES[(this.level - 1) % ANIMAL_TYPES.length];
      challenge.groups.forEach((group, index) => {
        const x = stacked ? center : center + (index === 0 ? -1 : 1) * (width + gap) / 2;
        const panelTop = top + (stacked ? index * (panelHeight + gap) : 0);
        const y = panelTop + panelHeight / 2;
        const panel = this.add.graphics();
        panel.fillStyle(0xfffbeb, 1);
        panel.fillRoundedRect(x - width / 2, panelTop, width, panelHeight, 18);
        panel.lineStyle(2, 0xe6c66a, 1);
        panel.strokeRoundedRect(x - width / 2, panelTop, width, panelHeight, 18);
        this.roundGroup.add(panel);
        // Center each row, keeping count independent from the total occupied area.
        // Both panels use identical boundaries, animal type and neutral palette.
        const cols = Math.min(group.count, maxCols);
        const rows = Math.ceil(group.count / cols);
        const size = baseSize * group.scale;
        const pitchX = baseSize * (group.spread === 1 ? 1.42 : 1.16);
        const pitchY = baseSize * 1.26;
        for (let row = 0; row < rows; row++) {
          const n = Math.min(cols, group.count - row * cols);
          for (let col = 0; col < n; col++) {
            const art = this.add.graphics();
            window.AprincarVectorArt.drawAnimal(art, animalType,
              x + (col - (n - 1) / 2) * pitchX,
              y + (row - (rows - 1) / 2) * pitchY, size);
            this.roundGroup.add(art);
          }
        }
        const value = index === 0 ? 'left' : 'right';
        const label = stacked ? (index === 0 ? 'Grupo de cima' : 'Grupo de baixo') : (index === 0 ? 'Grupo esquerdo' : 'Grupo direito');
        this.target(value, x, y, width, panelHeight, 'choice');
        const button = this.addRoundControl(`${label}: ${group.count} ${group.count === 1 ? 'bicho' : 'bichos'}`,
          x, y, width, panelHeight, () => this.choose(value));
        button.style.pointerEvents = 'auto';
        button.style.cursor = 'pointer';
        button.style.touchAction = 'manipulation';
      });
      const equalY = compact ? top + panelHeight / 2 : top + blockHeight + 10 + actionHeight / 2;
      const equalX = compact ? stage.right - equalWidth / 2 : center;
      const equalBox = this.addCardButton(equalX, equalY, equalWidth, actionHeight, '= Igual', 'equal', C.white, 'choice');
      const equalButton = this.addRoundControl('Mesma quantidade', equalX, equalY,
        equalBox.width, equalBox.height, () => this.choose('equal', equalBox));
      equalButton.style.pointerEvents = 'auto';
      equalButton.style.cursor = 'pointer';
      equalButton.style.touchAction = 'manipulation';
      this.positionControls();
      if (restoreFocus) this.controlTargets[0]?.button.focus({preventScroll: true});
      this.publishRound({
        mode: 'counting', variant: 'animals', familyId: 'quantities',
        objective: window.APRINCAR_GAME_CONFIG.objective, level: this.level,
        challenge, targets: this.testTargets,
        viewport: {width: layout.width, height: layout.height, portrait: layout.portrait},
        attempts: this.attempts
      });
    }

    nextRound() {
      this.clearRound();
      const restoreFocus = this.createRoundControls();
      this.levelText.setText(`Fase ${this.level}`);

      const seed = (Date.now() % 100000) + this.level * 97;
      const rng = createSeededRandom(seed);
      this.challenge = generateAnimalChallenge({ rng, seed, level: this.level });
      if (this.challenge.type === 'comparison') {
        this.comparisonRound(restoreFocus);
        return;
      }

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

      this.publishRound({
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
        attempts: this.attempts
      });
    }
  }

  new Phaser.Game(window.createAprincarPhaserConfig(CountingAnimalsScene));
})();
