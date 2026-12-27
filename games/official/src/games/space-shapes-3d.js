// Formas no Espaço 3D — Missão Espacial
(async () => {
  const CFG = window.APRINCAR_GAME_CONFIG;
  const THREE = window.THREE;
  const root = document.getElementById('game');
  const BRAND = window.APRINCAR_BRAND;

  root.innerHTML = `
    <div class="three-ui${window.parent !== window ? ' three-ui--embedded' : ''}">
      <div class="three-brand">${BRAND.lockupHtml}</div>
      <div id="three-level">Fase 1</div>
      <h1 id="three-prompt"></h1>
      <p id="three-status">Toque na forma correta.</p>
    </div>
    <canvas id="three-canvas"></canvas>
  `;

  let canvas = document.getElementById('three-canvas');
  const hud = root.querySelector('.three-ui');
  let renderer;
  let surface;
  let focusFirstShape = false;

  // Do not begin an SDK session on an unsupported device without consent.
  // A canvas with a failed/lost GL context cannot be reused for Canvas 2D.
  function offerAlternative(interrupted, onChoose) {
    const replacement = document.createElement('canvas');
    replacement.id = 'three-canvas';
    const context = replacement.getContext('2d');
    const notice = document.createElement('section');
    notice.style.cssText = 'position:fixed;inset:0;z-index:5;display:flex;overflow:auto;padding:16px;text-align:center;background:#f7f6f2;color:#14213f;line-height:1.4';
    const heading = interrupted ? 'Imagem indisponível' : 'Este jogo 3D não está disponível';
    const exit = interrupted
      ? 'Você também pode esperar a imagem voltar ou sair pela seta.'
      : 'Toque na seta para voltar e escolha outra brincadeira.';
    notice.innerHTML = `
      <div style="margin:auto;width:min(100%,420px)">
        <h1 ${interrupted ? 'role="alert"' : ''} style="margin:0;font-size:clamp(22px,min(5vw,8vh),28px);line-height:1.2">${heading}</h1>
        ${context ? `
          <p style="margin:12px 0;font-size:17px">Em 2D, você pode girar e escolher as mesmas formas.</p>
          <button type="button" style="background:#1d4ed8;color:white;font:inherit;font-size:17px;font-weight:700;border:0;border-radius:16px;padding:10px 24px;min-height:52px;cursor:pointer;outline-offset:4px;touch-action:manipulation">Explorar em 2D</button>
        ` : ''}
        <p ${interrupted ? '' : 'role="status"'} style="margin:16px auto 0;max-width:32ch;font-size:15px;color:#475569">${exit}</p>
      </div>`;
    const button = notice.querySelector('button');
    button?.addEventListener('click', event => {
      if (!notice.isConnected) return;
      renderer?.dispose();
      renderer = undefined;
      surface = context;
      if (canvas.isConnected) canvas.replaceWith(replacement);
      else root.append(replacement);
      canvas = replacement;
      notice.remove();
      onChoose(event.detail === 0);
    }, { once: true });
    root.append(notice);
    return notice;
  }

  try {
    const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (context) renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  } catch {
    // An available context may still fail during shader/renderer setup.
  }
  if (!renderer) {
    canvas.remove();
    hud.hidden = true;
    focusFirstShape = await new Promise(resolve => offerAlternative(false, resolve));
    hud.hidden = false;
  }
  const prompt = document.getElementById('three-prompt');
  const status = document.getElementById('three-status');
  status.setAttribute('role', 'status');
  status.style.color = '#475569';
  status.style.minHeight = '2.6em';
  status.style.lineHeight = '1.3';
  const replay = window.AprincarInstructions.createReplayButton(
    () => prompt.textContent || '',
    message => {
      if (status.textContent !== 'Arraste para observar e toque na forma correta.' &&
          !status.hasAttribute('data-instruction-notice')) return;
      status.textContent = message;
      status.setAttribute('data-instruction-notice', '');
    },
    () => {
      if (!status.hasAttribute('data-instruction-notice')) return;
      status.textContent = 'Arraste para observar e toque na forma correta.';
      status.removeAttribute('data-instruction-notice');
    }
  );
  hud.append(replay);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf7f6f2);

  // Parallel projection keeps circles round and parallel edges parallel,
  // including solids near either edge of a short landscape viewport.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.z = 10;
  let unitsPerPixel;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x7b6bbd, 2.1));
  const light = new THREE.DirectionalLight(0xffffff, 2.2);
  light.position.set(4, 6, 5);
  scene.add(light);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let objects = [];
  let level = 1;
  let completedInVisit = 0;
  let roundPauseOpen = false;
  let roundSaveAllowed = true;
  let roundDemo = false;
  let answer = '';
  let seed;
  let locked = false;
  let contextLost = false;
  let contextNotice;
  let previousFocus;
  let pendingFrame;
  // Show depth briefly, then leave the solid at the angle being inspected.
  // Motion is time-based so a slow device sees the same initial rotation.
  const introMs = 1600;
  let introStart;
  let lastIntroAngle = 0;
  let evidenceStatus = 'idle';
  let attempts = 0;
  let consecutiveFailures = 0;
  let gesture;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const defs = [
    {
      id: 'cube',
      label: 'cubo',
      example: 'Um dado lembra um cubo.',
      geom: () => new THREE.BoxGeometry(1.6, 1.6, 1.6)
    },
    {
      id: 'sphere',
      label: 'esfera',
      example: 'Uma bola lembra uma esfera.',
      geom: () => new THREE.SphereGeometry(1.05, 40, 24)
    },
    {
      id: 'cone',
      label: 'cone',
      example: 'Uma casquinha de sorvete lembra um cone.',
      geom: () => new THREE.ConeGeometry(1.05, 1.9, 40)
    },
    {
      id: 'cylinder',
      label: 'cilindro',
      example: 'Uma lata lembra um cilindro.',
      geom: () => new THREE.CylinderGeometry(0.95, 0.95, 1.8, 40)
    }
  ];

  function viewport() {
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || window.innerWidth || 390;
    const height = rect.height || window.innerHeight || 844;
    return {
      rect,
      width,
      height,
      portrait: height >= width,
      touchTarget: Math.max(64, Math.min(92, Math.min(width, height) * 0.20))
    };
  }

  // Native keyboard targets follow the projected shapes; pointer gestures
  // continue through the original canvas and raycaster.
  const controls = document.createElement('div');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Formas para escolher');
  controls.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2';
  const keyboardHelp = document.createElement('span');
  keyboardHelp.id = 'three-keyboard-help';
  keyboardHelp.textContent = 'Setas: gire. Enter ou Espaço: escolha.';
  keyboardHelp.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
  controls.append(keyboardHelp);
  root.append(controls);
  let shapeButtons = [];

  function positionControls() {
    const view = viewport();
    const targets = publishedTargets();
    shapeButtons.forEach((button, index) => {
      const t = targets[index];
      if (!t) return;
      const mesh = objects[index];
      // The hit target is at least 64px, but the solid can render larger.
      // Keep the focus outline outside the visible shape and inside the stage.
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const radius = mesh.geometry.boundingSphere.radius * 1.08;
      const radiusPixels = radius / unitsPerPixel;
      const half = Math.min(t.w, t.h) / 2;
      const room = Math.min(t.x - t.w / 2 - 4, view.width - t.x - t.w / 2 - 4,
        t.y - t.h / 2 - playArea.y - 4, view.height - t.y - t.h / 2 - 4);
      const outlineOffset = Math.max(0, Math.min(room, Math.ceil(radiusPixels - half + 4)));
      Object.assign(button.style, {
        outlineOffset: outlineOffset + 'px',
        left: (view.rect.left + t.x - t.w / 2) + 'px',
        top: (view.rect.top + t.y - t.h / 2) + 'px',
        width: t.w + 'px',
        height: t.h + 'px'
      });
    });
  }

  function createShapeControls(restoreFocus) {
    for (const button of shapeButtons) button.remove();
    shapeButtons = objects.map((object, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      // Naming the solid would give away the answer to this visual task.
      button.setAttribute('aria-label', 'Forma ' + (index + 1));
      button.setAttribute('aria-describedby', keyboardHelp.id);
      button.style.cssText = 'position:fixed;background:transparent;border:0;padding:0;border-radius:14px;pointer-events:none';
      button.addEventListener('focus', () => {
        button.style.outline = '3px solid #14213f';
        if (!locked && status.textContent === 'Arraste para observar e toque na forma correta.') {
          status.textContent = keyboardHelp.textContent;
        }
      });
      button.addEventListener('blur', () => {
        button.style.outline = '';
        if (status.textContent === keyboardHelp.textContent) {
          status.textContent = 'Arraste para observar e toque na forma correta.';
        }
      });
      button.addEventListener('click', () => choose(object));
      button.addEventListener('keydown', (event) => {
        const angles = {ArrowLeft: [0, -0.25], ArrowRight: [0, 0.25],
          ArrowUp: [-0.25, 0], ArrowDown: [0.25, 0]};
        const angle = angles[event.key];
        if (angle) {
          event.preventDefault();
          if (!locked && !contextLost) {
            cancelGesture();
            introStart = undefined;
            objects.forEach(mesh => {
              mesh.rotation.x += angle[0];
              mesh.rotation.y += angle[1];
            });
            publish({ lastGesture: 'keyboard-rotate' });
          }
        } else if (event.key === 'Enter' && event.repeat) {
          event.preventDefault();
        }
      });
      controls.append(button);
      return button;
    });
    positionControls();
    if (restoreFocus) shapeButtons[0]?.focus({preventScroll: true});
  }

  // Conservative clearance includes rotation, the 1.08 hint scale and idle float.
  const clearanceRadius = 1.60;
  const separation = 3.75;
  let playArea;

  function stageFor(view) {
    const header = hud.getBoundingClientRect();
    const margin = 12;
    const top = Math.min(view.height - margin - 1,
      Math.max(margin, Math.ceil(header.bottom - view.rect.top) + 10));
    return {
      x: margin,
      y: top,
      width: Math.max(1, view.width - margin * 2),
      height: Math.max(1, view.height - top - margin)
    };
  }

  function positions(count, area) {
    const half = separation / 2;
    // Use the usable aspect, not the device orientation: the HUD occupies
    // proportionally more space in a short landscape viewport.
    if (area.width / area.height >= 1.55) {
      return Array.from({length: count}, (_, index) => ({
        x: (index - (count - 1) / 2) * separation,
        y: 0
      }));
    }
    if (count <= 3) return [
      {x: -half, y: half}, {x: half, y: half}, {x: 0, y: -half}
    ].slice(0, count);
    return [
      {x: -half, y: half}, {x: half, y: half},
      {x: -half, y: -half}, {x: half, y: -half}
    ].slice(0, count);
  }

  function resize() {
    if (!objects.length) return;
    cancelGesture();
    const view = viewport();
    playArea = stageFor(view);
    const layout = positions(objects.length, playArea);
    objects.forEach((object, index) => {
      const point = layout[index];
      object.userData.baseX = point.x;
      object.userData.baseY = point.y;
      object.position.set(point.x, point.y, 0);
    });

    const ratio = Math.min(devicePixelRatio, 2);
    if (surface) {
      canvas.width = Math.round(view.width * ratio);
      canvas.height = Math.round(view.height * ratio);
      surface.setTransform(ratio, 0, 0, ratio, 0, 0);
    } else if (!contextLost) {
      if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
      renderer.setSize(view.width, view.height, false);
      // The WebGL viewport origin is bottom-left, unlike our CSS coordinates.
      renderer.setViewport(playArea.x, view.height - playArea.y - playArea.height,
        playArea.width, playArea.height);
    }
    const maxX = Math.max(0, ...layout.map(p => Math.abs(p.x))) + clearanceRadius;
    const maxY = Math.max(0, ...layout.map(p => Math.abs(p.y))) + clearanceRadius;
    unitsPerPixel = 2 * Math.max(maxX / playArea.width, maxY / playArea.height);
    camera.right = playArea.width * unitsPerPixel / 2;
    camera.left = -camera.right;
    camera.top = playArea.height * unitsPerPixel / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    publish();
    positionControls();
  }

  addEventListener('resize', resize);
  // Text enlargement and font fallback can grow the instructions without
  // resizing the iframe. Ignore notifications for unchanged stage bounds.
  new ResizeObserver(() => {
    if (playArea && stageFor(viewport()).y !== playArea.y) resize();
  }).observe(hud);

  function project(point, area) {
    const clip = point.clone().project(camera);
    return {
      x: area.x + (clip.x + 1) * area.width / 2,
      y: area.y + (1 - clip.y) * area.height / 2
    };
  }

  function publishedTargets() {
    const view = viewport();
    const area = playArea || stageFor(view);
    camera.updateMatrixWorld(true);

    return objects.map((object) => {
      const { x, y } = project(object.position, area);
      const size = view.touchTarget;
      return {
        value: object.userData.id,
        kind: 'shape',
        color: object.material.color.getHex(),
        pitch: object.rotation.x,
        yaw: object.rotation.y,
        x, y, w: size, h: size,
        normalized: { x: x / view.width, y: y / view.height }
      };
    });
  }

  function publish(values = {}) {
    requestDraw();
    const view = viewport();
    window.__APRINCAR_GAME_STATE__ = {
      mode: 'three',
      renderMode: surface ? 'canvas2d' : 'webgl',
      variant: CFG.variant,
      familyId: 'spatial',
      objective: CFG.objective,
      level,
      seed,
      challenge: { answer },
      targets: publishedTargets(),
      viewport: {
        width: view.width,
        height: view.height,
        portrait: view.portrait
      },
      inputReady: objects.length > 0 && !locked && !contextLost && !roundPauseOpen,
      evidenceStatus,
      ...(evidenceStatus === 'unconfirmed' ? { lastResult: 'error' } : {}),
      attempts,
      ...values
    };
  }

  function round() {
    introStart = renderer && !reducedMotion.matches ? performance.now() : undefined;
    lastIntroAngle = 0;
    const restoreFocus = controls.contains(document.activeElement);
    const previous = new Map(objects.map(mesh => [mesh.userData.id, mesh.material.color.getHex()]));
    cancelGesture();
    window.AprincarInstructions.stop();
    objects.forEach((object) => {
      scene.remove(object);
      object.geometry.dispose();
      object.material.dispose();
    });

    objects = [];
    locked = false;
    evidenceStatus = 'idle';
    attempts = 0;
    consecutiveFailures = 0;

    document.getElementById('three-level').textContent = `Fase ${level}`;

    seed = (Date.now() % 100000) + level * 131;
    // Spread consecutive clock ticks before the first draw of the shared LCG.
    const rng = createSeededRandom(Math.imul(seed, 0x9e3779b1));
    const pool = shuffle(rng, defs).slice(0, level < 5 ? 3 : 4);
    answer = pool[Math.floor(rng() * pool.length)].id;
    // The same tilted starting view for all options keeps the top of a
    // cylinder visible, without marking a particular solid by its angle.
    const pitch = 0.48 + rng() * 0.14;
    const yaw = 0.38 + rng() * 0.24;
    const palette = shuffle(rng, defs.map(def => spatialColorFor(def.id, level)));
    // Preserve a change of color between rounds, including repeated solids.
    // Of four shifts, at least one avoids all matches. With four shared
    // solids the forbidden shifts sum to 0 mod 4, unlike {0,1,2,3}.
    for (let shift = 0; shift < 3 && pool.some((def, i) => previous.get(def.id) === palette[i]); shift++) {
      palette.push(palette.shift());
    }

    const answerDef = pool.find((item) => item.id === answer);
    document.getElementById('three-prompt').textContent =
      `Encontre ${answerDef.id === 'sphere' ? 'a' : 'o'} ${answerDef.label}`;
    document.getElementById('three-status').textContent =
      'Arraste para observar e toque na forma correta.';

    pool.forEach((definition, index) => {
      const mesh = new THREE.Mesh(
        definition.geom(),
        new THREE.MeshStandardMaterial({
          color: palette[index],
          roughness: 0.45,
          metalness: 0.04
        })
      );
      mesh.rotation.set(pitch, yaw, 0);
      mesh.userData = {
        ...definition,
        baseX: 0,
        baseY: 0
      };
      scene.add(mesh);
      objects.push(mesh);
    });

    resize();
    createShapeControls(restoreFocus || focusFirstShape);
    focusFirstShape = false;
  }

  function showAnswerHint() {
    const correct = objects.find(
      (object) => object.userData.id === answer
    );
    if (!correct) return;

    correct.material.emissive.setHex(0xfbbf24);
    correct.material.emissiveIntensity = 0.45;
    correct.scale.setScalar(1.08);
    document.getElementById('three-status').textContent =
      'Dica: a forma certa está brilhando.';
  }

  async function choose(mesh) {
    if (locked || contextLost || !objects.includes(mesh)) return;

    const failuresBeforeAttempt = consecutiveFailures;
    const assistance =
      failuresBeforeAttempt >= 2 ? 'visual-cue' : 'none';
    const independent = failuresBeforeAttempt === 0;
    const ok = mesh.userData.id === answer;

    cancelGesture();
    window.AprincarInstructions.stop();
    locked = true;
    shapeButtons.forEach(button => button.setAttribute('aria-disabled', 'true'));
    attempts += 1;

    status.textContent = 'Guardando resposta...';
    evidenceStatus = 'pending';
    publish({ assistance, independent });

    try {
      const response = await aprincar.evidence.submit({
        skillId: CFG.skillId,
        result: ok ? 'success' : 'failure',
        independent,
        assistance,
        difficulty: Math.min(1, 0.25 + level * 0.045),
        confidence: ok ? 0.95 : 0.8,
        attempts,
        metadata: {
          level,
          target: answer,
          selected: mesh.userData.id
        }
      });
      if (response?.accepted !== true) throw new Error('Evidence acknowledgement missing');
      if (ok) {
        if (typeof response.evidenceId !== 'string' || !response.evidenceId) throw new Error('Evidence proof missing');
        const reward = await aprincar.rewards.request({ reason: 'geometry-3d', amount: 2, proofVersion: 2, evidenceId: response.evidenceId });
        if (!reward?.id && reward?.granted !== true) throw new Error('Reward acknowledgement missing');
      }
    } catch (error) {
      // The host may have persisted the evidence even if its reply was lost.
      // Do not resubmit, award a star, advance, or leave false feedback visible.
      status.textContent = 'Registro não confirmado. Saia e tente de novo.';
      evidenceStatus = 'unconfirmed';
      publish({ assistance, independent: false });
      console.warn('Aprincar 3D evidence could not be confirmed', error);
      return;
    }

    status.textContent = ok
      ? 'Isso! ' + mesh.userData.example
      : 'Quase! Gire e observe de novo.';
    evidenceStatus = 'confirmed';
    publish({ lastResult: ok ? 'success' : 'failure', assistance, independent });

    if (window.AprincarAudio) {
      if (ok) window.AprincarAudio.success();
      else window.AprincarAudio.softError();
    }

    if (ok) {
      consecutiveFailures = 0;
      let progressWarning = '';
      if (roundSaveAllowed) {
        try {
          const saved = await window.AprincarRoundSession.save(level + 1);
          roundDemo = saved.demo;
        } catch (error) {
          roundSaveAllowed = false;
          progressWarning = 'Não foi possível guardar sua fase. Peça ajuda a um adulto.';
          console.warn('Could not save round progress', error);
        }
      } else progressWarning = 'Não foi possível guardar sua fase. Peça ajuda a um adulto.';
      setTimeout(() => {
        level += 1;
        completedInVisit += 1;
        if (completedInVisit >= window.AprincarRoundSession.batchSize || progressWarning) {
          roundPauseOpen = true;
          publish({ roundPause: true });
          const warning = progressWarning || (roundDemo ? 'Nesta demonstração, a fase não será guardada ao sair.' : '');
          const pause = window.AprincarRoundSession.offer(() => {
            roundPauseOpen = false;
            completedInVisit = 0;
            round();
          }, warning);
          const idea = document.createElement('p');
          idea.textContent = mesh.userData.example + ' Que outro objeto tem essa forma?';
          pause.querySelector('.aprincar-break-actions').before(idea);
        } else round();
      }, 850);
      return;
    }

    consecutiveFailures += 1;
    locked = false;
    shapeButtons.forEach(button => button.removeAttribute('aria-disabled'));

    if (consecutiveFailures >= 2) showAnswerHint();

    publish({
      lastResult: 'failure',
      assistance:
        consecutiveFailures >= 2 ? 'visual-cue' : 'none',
      independent: false
    });
  }

  function cancelGesture() {
    const active = gesture;
    gesture = undefined;
    if (active && canvas.hasPointerCapture(active.id)) canvas.releasePointerCapture(active.id);
  }

  function moved(event) {
    return Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8;
  }

  // Discard the entire gesture on interruption, including a second contact.
  // The OS can coalesce every move between a press and a distant release.
  root.addEventListener('pointerdown', (event) => {
    if (gesture) return cancelGesture();
    if (event.target !== canvas || !event.isPrimary || event.button !== 0 || locked || contextLost) return;
    const x = event.clientX;
    const y = event.clientY;
    introStart = undefined;
    canvas.setPointerCapture(event.pointerId);
    gesture = { id: event.pointerId, x, y, lastX: x, lastY: y, start: objectAt(x, y), dragging: false };
  });

  root.addEventListener('pointermove', (event) => {
    if (event.pointerId !== gesture?.id || locked || contextLost) return;
    if (!(event.buttons & 1)) return cancelGesture();
    if (!gesture.dragging && !moved(event)) return;
    gesture.dragging = true;
    const dx = (event.clientX - gesture.lastX) * 0.012;
    const dy = (event.clientY - gesture.lastY) * 0.008;
    objects.forEach((object) => {
      object.rotation.y += dx;
      object.rotation.x += dy;
    });
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    publish({ lastGesture: 'drag' });
  });

  function objectAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const area = playArea;
    if (!area || localX < area.x || localX > area.x + area.width ||
        localY < area.y || localY > area.y + area.height) return null;
    pointer.x = ((localX - area.x) / area.width) * 2 - 1;
    pointer.y = -((localY - area.y) / area.height) * 2 + 1;

    scene.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(objects)[0];
    if (hit) return hit.object;

    const targets = publishedTargets();

    let nearest = null;
    let nearestDistance = Infinity;

    for (const target of targets) {
      const distance = Math.hypot(localX - target.x, localY - target.y);
      const radius = Math.max(target.w, target.h) / 2;
      if (distance <= radius && distance < nearestDistance) {
        nearest = objects.find(
          (object) => object.userData.id === target.value
        );
        nearestDistance = distance;
      }
    }

    return nearest;
  }

  root.addEventListener('pointerup', (event) => {
    if (event.pointerId !== gesture?.id) return;
    const { start, dragging } = gesture;
    const tapped = !dragging && !moved(event) && event.button === 0 && event.isPrimary;
    cancelGesture();
    if (!tapped || locked || contextLost || !start || event.target !== canvas) return;
    if (start !== objectAt(event.clientX, event.clientY)) return;
    publish({ lastGesture: 'tap' });
    choose(start);
  });

  for (const type of ['pointercancel', 'lostpointercapture']) {
    root.addEventListener(type, event => {
      if (event.pointerId === gesture?.id) cancelGesture();
    });
  }
  addEventListener('blur', cancelGesture);
  addEventListener('aprincar-mouse-cancel', cancelGesture);
  document.addEventListener('visibilitychange', cancelGesture);

  function resumeView(byKeyboard = false) {
    contextLost = false;
    controls.inert = false;
    hud.inert = false;
    contextNotice?.remove();
    contextNotice = undefined;
    resize();
    if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
    else if (byKeyboard) shapeButtons[0]?.focus({preventScroll: true});
    previousFocus = undefined;
  }

  renderer?.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    if (event.target !== canvas || contextLost) return;
    contextLost = true;
    cancelGesture();
    if (root.contains(document.activeElement)) previousFocus = document.activeElement;
    controls.inert = true;
    hud.inert = true;
    contextNotice = offerAlternative(true, resumeView);
    if (previousFocus) contextNotice.querySelector('button')?.focus({preventScroll: true});
    publish();
  });

  renderer?.domElement.addEventListener('webglcontextrestored', event => {
    // A late recovery on the detached WebGL canvas must not replace the
    // user's choice or restart a round with an outstanding acknowledgement.
    if (event.target === canvas && contextLost && !renderer.getContext().isContextLost()) resumeView();
  });

  (async () => {
    await aprincar.session.start({ mode: 'geometry-3d' });
    try {
      const previous = await window.AprincarRoundSession.restore();
      level = previous.level;
      roundDemo = previous.demo;
    } catch (error) {
      roundSaveAllowed = false;
      console.warn('Could not restore round progress', error);
    }
    round();
    if (!roundSaveAllowed) {
      locked = true;
      roundPauseOpen = true;
      publish({ progressStatus: 'unconfirmed' });
      window.AprincarRoundSession.offer(() => {
        locked = false;
        roundPauseOpen = false;
        publish();
      }, 'Não foi possível recuperar sua fase. Nesta visita, a fase não será guardada.');
    }
  })();

  // The four solids are convex and separated. Project their actual front
  // faces into the same viewport used for WebGL, the raycaster and focus.
  function drawProjection() {
    const ctx = surface;
    const area = playArea;
    const sunlight = light.position.clone().normalize();
    const normal = new THREE.Vector3();
    const edge = new THREE.Vector3();
    ctx.fillStyle = scene.background.getStyle();
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.2;
    scene.updateMatrixWorld(true);
    for (const mesh of objects) {
      const { color, emissive, emissiveIntensity } = mesh.material;
      const glow = emissive.clone().multiplyScalar(emissiveIntensity);
      // The silhouette of an orthographic sphere is exactly a circle.
      // Shade it directly instead of rasterizing ~1800 tiny triangles.
      if (mesh.userData.id === 'sphere') {
        const { x, y } = project(mesh.position, area);
        const radius = mesh.geometry.parameters.radius * mesh.scale.x / unitsPerPixel;
        const gradient = ctx.createRadialGradient(x + radius * 0.32, y - radius * 0.42, 0, x, y, radius);
        gradient.addColorStop(0, color.clone().multiplyScalar(1.32).addScalar(0.16).add(glow).getStyle());
        gradient.addColorStop(0.45, color.clone().add(glow).getStyle());
        gradient.addColorStop(1, color.clone().multiplyScalar(0.34).add(glow).getStyle());
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const { index, attributes } = mesh.geometry;
      const points = [];
      const pixels = [];
      for (let i = 0; i < attributes.position.count; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(attributes.position, i).applyMatrix4(mesh.matrixWorld);
        points.push(point);
        pixels.push(project(point, area));
      }
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i);
        const b = index.getX(i + 1);
        const c = index.getX(i + 2);
        const p = pixels[a], q = pixels[b], r = pixels[c];
        // Screen Y points down, so clockwise or degenerate faces are hidden.
        if ((q.x - p.x) * (r.y - p.y) >= (q.y - p.y) * (r.x - p.x)) continue;
        normal.subVectors(points[b], points[a]).cross(edge.subVectors(points[c], points[a])).normalize();
        const shade = 0.48 + 0.68 * Math.max(0, normal.dot(sunlight)) + 0.12 * normal.y;
        ctx.fillStyle = ctx.strokeStyle = color.clone().multiplyScalar(shade).add(glow).getStyle();
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.lineTo(r.x, r.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function requestDraw() {
    if (pendingFrame || document.hidden || contextLost || roundPauseOpen || !objects.length) return;
    pendingFrame = requestAnimationFrame(time => {
      pendingFrame = undefined;
      if (document.hidden || contextLost || roundPauseOpen) return;
      if (locked || reducedMotion.matches) introStart = undefined;
      if (introStart !== undefined) {
        const progress = Math.min(1, Math.max(0, time - introStart) / introMs);
        const angle = 0.48 * (1 - (1 - progress) ** 2);
        objects.forEach(object => { object.rotation.y += angle - lastIntroAngle; });
        lastIntroAngle = angle;
        if (progress === 1) introStart = undefined;
      }
      if (surface) drawProjection();
      else renderer.render(scene, camera);
      if (introStart !== undefined) requestDraw();
    });
  }

  document.addEventListener('visibilitychange', requestDraw);
  reducedMotion.addEventListener('change', requestDraw);
})();
