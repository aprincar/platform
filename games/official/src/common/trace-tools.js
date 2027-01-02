// Shared tracing helpers for mobile-first pre-writing and handwriting games.
(() => {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function toPixels(paths, bounds) {
    return paths.map((stroke) =>
      stroke.map(([x, y]) => ({
        x: bounds.left + x * bounds.width,
        y: bounds.top + y * bounds.height
      }))
    );
  }

  // Curves pass through every point. A repeated point is a corner.
  function smoothPaths(paths, steps = 6) {
    return paths.map((stroke) => {
      const runs = [[stroke[0]]];
      for (let index = 1; index < stroke.length; index += 1) {
        const [x, y] = stroke[index - 1];
        if (x === stroke[index][0] && y === stroke[index][1]) runs.push([stroke[index]]);
        else runs[runs.length - 1].push(stroke[index]);
      }
      const curve = [stroke[0]];
      for (const run of runs) {
        for (let index = 1; index < run.length; index += 1) {
          const from = run[index - 1], to = run[index];
          const before = run[index - 2] ?? from, after = run[index + 1] ?? to;
          const last = run.length === 2 ? 1 : steps;
          for (let step = 1; step <= last; step += 1) {
            const t = step / last;
            curve.push([0, 1].map((axis) => t === 1 ? to[axis] : 0.5 * (2 * from[axis]
              + (to[axis] - before[axis]) * t
              + (2 * before[axis] - 5 * from[axis] + 4 * to[axis] - after[axis]) * t * t
              + (3 * from[axis] - before[axis] - 3 * to[axis] + after[axis]) * t * t * t)));
          }
        }
      }
      return curve;
    });
  }

  // Phaser cuts a circle into a hundred points on every frame. Ten sides look round at this size.
  function drawJoint(graphics, x, y, radius) {
    for (let side = 0; side < 10; side += 1) {
      const from = side * Math.PI / 5, to = (side + 1) * Math.PI / 5;
      graphics.fillTriangle(x, y,
        x + radius * Math.cos(from), y + radius * Math.sin(from),
        x + radius * Math.cos(to), y + radius * Math.sin(to));
    }
  }

  // Below this turn the gap between two pieces is under a pixel and needs no joint.
  function turns(a, b, c) {
    const angle = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x));
    return Math.min(angle, 2 * Math.PI - angle) > 0.2;
  }

  function drawGuide(graphics, paths, bounds, color, alpha = 0.28, width = 12) {
    const pixels = toPixels(paths, bounds);
    // The board is white. A solid tint keeps the joints from showing as darker marks.
    const tint = [16, 8, 0].reduce((sum, shift) =>
      sum + (Math.round(255 - (255 - ((color >> shift) & 255)) * alpha) << shift), 0);
    graphics.lineStyle(width, tint, 1);
    graphics.fillStyle(tint, 1);
    for (const stroke of pixels) {
      if (stroke.length < 2) continue;
      graphics.beginPath();
      graphics.moveTo(stroke[0].x, stroke[0].y);
      for (let index = 1; index < stroke.length; index += 1) {
        graphics.lineTo(stroke[index].x, stroke[index].y);
      }
      graphics.strokePath();
      stroke.forEach((point, index) => {
        const before = stroke[index - 1], after = stroke[index + 1];
        if (!before || !after || turns(before, point, after)) drawJoint(graphics, point.x, point.y, width / 2);
      });
    }
    return pixels;
  }

  // The dot marks the true starting point. Place the optional caption in
  // nearby white space, outside both the marker and every guide component.
  function drawStartCue(scene, paths, bounds, label) {
    const start = paths[0]?.[0];
    if (!start) return null;
    const { C, FONT } = window.AprincarConstants;
    const marker = scene.add.circle(start.x, start.y, 10, C.leaf, 0.95);
    const text = scene.add.text(0, 0, label, {
      fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#166534'
    });
    scene.roundGroup.add([marker, text]);
    const { width, height } = text;
    const lines = segments(paths);
    const gap = 16;
    const centerX = start.x - width / 2, centerY = start.y - height / 2;
    const positions = [gap, gap * 2, gap * 3, gap * 4, gap * 5].flatMap((offset) => {
      const left = start.x - offset - width, right = start.x + offset;
      const above = start.y - offset - height, below = start.y + offset;
      return [
        [centerX, above], [centerX, below], [right, centerY], [left, centerY],
        [right, above], [right, below], [left, above], [left, below]
      ];
    });
    for (const [desiredX, desiredY] of positions) {
      const x = clamp(desiredX, bounds.left + 6, bounds.left + bounds.width - width - 6);
      const y = clamp(desiredY, bounds.top + 6, bounds.top + bounds.height - height - 6);
      if (x < bounds.left + 6 || y < bounds.top + 6) continue;
      const gapX = Math.max(0, x - start.x, start.x - x - width);
      const gapY = Math.max(0, y - start.y, start.y - y - height);
      if (Math.hypot(gapX, gapY) < gap) continue;
      // Sample every 2px, leaving clearance for the 14px guide and its edges.
      const overlaps = lines.some(({ a, b, length }) => {
        const steps = Math.ceil(length / 2);
        for (let i = 0; i <= steps; i++) {
          const px = a.x + (b.x - a.x) * i / steps;
          const py = a.y + (b.y - a.y) * i / steps;
          if (px > x - 10 && px < x + width + 10 &&
              py > y - 10 && py < y + height + 10) return true;
        }
        return false;
      });
      if (!overlaps) return text.setPosition(x, y);
    }
    // Keep the nonverbal marker even if a very small surface has no free space.
    text.setVisible(false);
    return null;
  }

  // Fit the actual visible stage (which excludes the HTML header and footer),
  // not a minimum height that may extend under the action buttons.
  function writingLayout(layout, withReference = false, wideTrail = false) {
    const stage = layout.stage;
    const actualHeight = stage.bottom - stage.top;
    const compactSide = !withReference && !layout.portrait && actualHeight >= 100 && actualHeight < 140;
    const buttonHeight = compactSide ? 48 : Math.max(layout.touchTarget, 58);
    const gap = compactSide ? 4 : 8;
    const side = !layout.portrait && (compactSide || actualHeight >= buttonHeight * 2 + gap + 8);
    let drawingBounds, referenceBounds, actions;
    if (side) {
      const actionWidth = Math.min(148, stage.width * .22);
      const referenceWidth = withReference ? Math.min(130, stage.width * .18) : 0;
      const availableLeft = stage.left + (referenceWidth ? referenceWidth + gap : 0);
      const availableWidth = stage.width - (availableLeft - stage.left) - actionWidth - gap;
      const inset = compactSide ? 2 : 6;
      const height = actualHeight - inset * 2;
      // The wide horizontal trail can use extra space without stretching
      // print and cursive letters beyond their regular landscape ratio.
      const maxAspect = withReference ? 1.75 : compactSide && wideTrail ? 4 : 2.4;
      const width = Math.min(availableWidth, height * maxAspect);
      drawingBounds = { left: availableLeft + (availableWidth - width) / 2, top: stage.top + inset, width, height };
      if (withReference) referenceBounds = { left: stage.left, top: stage.top + 6, width: referenceWidth, height };
      const x = stage.right - actionWidth / 2;
      const y = (stage.top + stage.bottom) / 2;
      actions = [{ x, y: y - (buttonHeight + gap) / 2, width: actionWidth, height: buttonHeight },
        { x, y: y + (buttonHeight + gap) / 2, width: actionWidth, height: buttonHeight }];
    } else {
      const top = stage.top + 6;
      const referenceHeight = withReference ? clamp(actualHeight * .20, 52, 110) : 0;
      if (withReference) referenceBounds = { left: stage.left, top, width: stage.width, height: referenceHeight };
      const drawingTop = top + (withReference ? referenceHeight + gap : 0);
      const buttonY = stage.bottom - buttonHeight / 2 - 2;
      drawingBounds = { left: stage.left, top: drawingTop, width: stage.width,
        height: Math.max(1, buttonY - buttonHeight / 2 - gap - drawingTop) };
      const width = Math.min((stage.width - 12) / 2, 220);
      actions = [{ x: stage.centerX - width / 2 - 6, y: buttonY, width, height: buttonHeight },
        { x: stage.centerX + width / 2 + 6, y: buttonY, width, height: buttonHeight }];
    }
    return { drawingBounds, referenceBounds, actions };
  }

  // Resize only the drawing surface. Clearing the round here would reset
  // assistance, attempts and the evidence lock while an acknowledgement is pending.
  function resizeTraceBoard(scene) {
    const state = window.__APRINCAR_GAME_STATE__;
    if (!scene.challenge || !scene.roundGroup || !state ||
        (state.viewport?.width === scene.layout.width && state.viewport?.height === scene.layout.height)) return;
    scene.detachTraceInput?.(true);
    scene.roundGroup.destroy(true);
    scene.roundGroup = scene.add.container(0, 0);
    scene.testTargets = [];
    scene.renderTraceRound(state);
  }

  function positionTraceActions(scene) {
    const rect = scene.game.canvas.getBoundingClientRect();
    const sx = rect.width / scene.scale.gameSize.width;
    const sy = rect.height / scene.scale.gameSize.height;
    scene.traceActionButtons?.forEach((button, index) => {
      const { x, y, width, height } = scene.traceActionGeometry[index];
      Object.assign(button.style, {
        left: `${rect.left + (x - width / 2) * sx}px`,
        top: `${rect.top + (y - height / 2) * sy}px`,
        width: `${width * sx}px`, height: `${height * sy}px`
      });
    });
  }

  function configureTraceActions(scene, { clearDrawing, checkDrawing, isDrawing }) {
    if (!scene.gameHud) return;
    scene.traceActionIsDrawing = isDrawing;
    if (!scene.traceActionLayer) {
      const layer = document.createElement('div');
      layer.setAttribute('role', 'group');
      layer.setAttribute('aria-label', 'Ações do desenho');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
      scene.traceActionButtons = ['Limpar', 'Conferir'].map(label => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', label);
        button.style.cssText = 'position:fixed;background:transparent;border:0;padding:0;border-radius:12px;pointer-events:none';
        button.addEventListener('focus', () => { button.style.outline = '3px solid #14213f'; button.style.boxShadow = '0 0 0 3px #fff'; });
        button.addEventListener('blur', () => { button.style.outline = ''; button.style.boxShadow = ''; });
        button.addEventListener('click', () => button.activate?.());
        layer.append(button);
        return button;
      });
      document.body.append(layer);
      scene.traceActionLayer = layer;
      scene.traceActionObserver = new ResizeObserver(() => positionTraceActions(scene));
      scene.traceActionObserver.observe(scene.game.canvas);
      if (scene.game.canvas.parentElement) scene.traceActionObserver.observe(scene.game.canvas.parentElement);
      const cleanup = () => {
        scene.traceActionObserver?.disconnect();
        scene.traceActionLayer?.remove();
        scene.traceActionLayer = null;
        scene.traceActionButtons = [];
      };
      scene.events.once('shutdown', cleanup);
      scene.events.once('destroy', cleanup);
    }
    scene.traceActionButtons[0].activate = clearDrawing;
    scene.traceActionButtons[1].activate = checkDrawing;
    positionTraceActions(scene);
    const unavailable = scene.locked || scene.roundPauseOpen || isDrawing();
    scene.traceActionButtons.forEach(button => {
      if (unavailable) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    });
  }

  function bindTraceInput(scene, { zone, ink, caption, drawingBounds, clear, check }, onCheck) {
    const { C } = window.AprincarConstants;
    const layout = scene.layout;
    let current = null;
    let pen = null;
    let pointerId = null;
    let actionPointer = null;
    // Solid ink with round joints: short pieces of a curve would otherwise leave notches.
    const inkWidth = layout.portrait ? 10 : 9;
    // Slow fingers send many points per pixel. Every piece is drawn again on each frame,
    // so skip what cannot be seen: pieces under 3px and joints on a nearly straight line.
    const startInk = (start) => {
      let before = null, last = start, tip = start;
      const piece = (point) => {
        ink.lineStyle(inkWidth, C.blue, 1);
        ink.fillStyle(C.blue, 1);
        ink.lineBetween(last.x, last.y, point.x, point.y);
        if (!before || turns(before, last, point)) drawJoint(ink, last.x, last.y, inkWidth / 2);
        before = last;
        last = point;
      };
      return {
        to(x, y) {
          tip = { x, y };
          if (Math.hypot(x - last.x, y - last.y) >= 3) piece(tip);
        },
        end() {
          if (tip !== last) piece(tip);
          if (before) drawJoint(ink, last.x, last.y, inkWidth / 2);
        }
      };
    };
    const redrawInk = () => {
      ink.clear();
      for (const stroke of scene.strokes) {
        const [first, ...rest] = toPixels([stroke.map(({ x, y }) => [x, y])], drawingBounds)[0];
        if (!first) continue;
        const pen = startInk(first);
        for (const { x, y } of rest) pen.to(x, y);
        pen.end();
      }
    };

    if (scene.strokes.length) {
      caption?.setVisible(false);
      redrawInk();
    }

    zone.on('pointerdown', (pointer) => {
      if (scene.locked || current) return;
      pointerId = pointer.id;
      caption?.setVisible(false);
      current = [];
      pen = startInk({ x: pointer.x, y: pointer.y });
      scene.strokes.push(current);
      appendPoint(current, normalizePoint(pointer, drawingBounds));
      scene.updateState({ strokeCount: scene.strokes.length, lastGesture: 'draw' });
    });

    zone.on('pointermove', (pointer) => {
      if (scene.locked || !pointer.isDown || pointer.id !== pointerId || !current || !pen) return;
      appendPoint(current, normalizePoint(pointer, drawingBounds));
      pen.to(pointer.x, pointer.y);
    });

    const finishStroke = (pointer, outside) => {
      if (actionPointer?.id === pointer.id) actionPointer = null;
      if (!current || pointer.id !== pointerId) return;
      const cancelled = outside || pointer.wasCanceled || pointer.x < 0 || pointer.y < 0 ||
        pointer.x > layout.width || pointer.y > layout.height;
      if (cancelled) {
        scene.strokes.splice(scene.strokes.indexOf(current), 1);
        redrawInk();
        if (!scene.strokes.length) caption?.setVisible(true);
        scene.statusText.setText('Continue o desenho.');
      } else {
        pen?.end();
      }
      if (!cancelled && !scene.locked && current.length >= 2) {
        scene.statusText.setText('Traço registrado. Toque em Conferir.');
        scene.gameFeedback?.removeAttribute('data-result');
      }
      current = null;
      pen = null;
      pointerId = null;
      scene.updateState({ strokeCount: scene.strokes.length, inputReady: !scene.locked });
    };
    const pointerUp = pointer => finishStroke(pointer, false);
    const pointerUpOutside = pointer => finishStroke(pointer, true);
    scene.input.on('pointerup', pointerUp);
    scene.input.on('pointerupoutside', pointerUpOutside);
    // A mouse released outside the sandbox can miss Phaser's mouseup.
    // The next physical press proves the old mouse gesture ended. Recover
    // before Phaser handles the new press, without canceling a finger's ink.
    const canvas = scene.game.canvas;
    const cancelStaleMouse = event => {
      if (event.pointerType !== 'mouse' || (event.type === 'pointerdown' && event.button !== 0)) return;
      const mouse = scene.input.mousePointer;
      if (mouse) finishStroke(mouse, true);
    };
    canvas.addEventListener('pointerdown', cancelStaleMouse);
    canvas.addEventListener('pointercancel', cancelStaleMouse);
    scene.detachTraceInput = (resizing = false) => {
      canvas.removeEventListener('pointerdown', cancelStaleMouse);
      canvas.removeEventListener('pointercancel', cancelStaleMouse);
      scene.input.off('pointerup', pointerUp);
      scene.input.off('pointerupoutside', pointerUpOutside);
      scene.detachTraceInput = null;
      if (current && resizing) {
        // An unfinished gesture belongs to the old coordinate system.
        scene.strokes.splice(scene.strokes.indexOf(current), 1);
        scene.input.resetPointers();
        scene.statusText.setText('Continue o desenho.');
      }
    };
    if (!scene.traceCleanupRegistered) {
      scene.traceCleanupRegistered = true;
      // A sandboxed frame may resize after Phaser's window resize event.
      // Observe its actual container and let the scale manager emit the resize.
      const parent = scene.game?.canvas?.parentElement;
      // Phaser suspends its game loop at the break. Reflow the retained
      // drawing behind the dialog without resuming input or starting a round.
      const syncPause = () => {
        if (!scene.roundPauseOpen || !scene.mobileFirst || window.innerWidth <= 0 || window.innerHeight <= 0) return;
        scene.scale.resize(window.innerWidth, window.innerHeight);
        scene.layoutChrome();
        resizeTraceBoard(scene);
      };
      window.addEventListener('resize', syncPause);
      const observer = parent && new ResizeObserver(() => {
        if (scene.roundPauseOpen) return syncPause();
        const { width, height } = parent.getBoundingClientRect();
        if (width <= 0 || height <= 0 ||
            (Math.abs(width - scene.scale.width) < 1 && Math.abs(height - scene.scale.height) < 1)) return;
        scene.scale.getParentBounds();
        scene.scale.refresh();
      });
      observer?.observe(parent);
      const cleanup = () => {
        window.removeEventListener('resize', syncPause);
        observer?.disconnect();
        scene.detachTraceInput?.();
        scene.traceCleanupRegistered = false;
        scene.events.off('shutdown', cleanup);
        scene.events.off('destroy', cleanup);
      };
      scene.events.once('shutdown', cleanup);
      scene.events.once('destroy', cleanup);
    }

    const armAction = (pointer, button) => {
      if (!scene.locked && !current && !actionPointer) actionPointer = { id: pointer.id, button };
    };
    const releaseAction = (pointer, button) => {
      if (actionPointer?.id !== pointer.id || actionPointer.button !== button) return false;
      actionPointer = null;
      return !pointer.wasCanceled && !scene.locked && !current;
    };
    clear.removeAllListeners('pointerup');
    clear.on('pointerdown', pointer => armAction(pointer, clear));
    const clearDrawing = () => {
      if (scene.locked || scene.roundPauseOpen || current || actionPointer) return;
      ink.clear();
      caption?.setVisible(true);
      scene.strokes = [];
      current = null; pen = null; pointerId = null;
      scene.statusText.setText('');
      scene.gameFeedback?.removeAttribute('data-result');
      scene.updateState({ strokeCount: 0, lastGesture: 'clear' });
    };
    clear.on('pointerup', pointer => { if (releaseAction(pointer, clear)) clearDrawing(); });

    check.removeAllListeners('pointerup');
    check.on('pointerdown', pointer => armAction(pointer, check));
    const checkDrawing = async () => {
      if (scene.locked || scene.roundPauseOpen || current || actionPointer) return;
      await onCheck();
    };
    check.on('pointerup', pointer => { if (releaseAction(pointer, check)) return checkDrawing(); });
    scene.configureTraceActions?.({ clearDrawing, checkDrawing, isDrawing: () => Boolean(current) });
  }

  function normalizePoint(pointer, bounds) {
    return {
      x: clamp((pointer.x - bounds.left) / bounds.width, 0, 1),
      y: clamp((pointer.y - bounds.top) / bounds.height, 0, 1),
      t: Date.now()
    };
  }

  function appendPoint(stroke, point) {
    // Keep both endpoints of a slow stroke; thinning old intermediate samples
    // avoids a fixed cap that silently cuts off the end of the drawing.
    if (stroke.length >= 220) {
      const last = stroke[stroke.length - 1];
      const reduced = stroke.filter((_, i) => i % 2 === 0);
      stroke.splice(0, stroke.length, ...reduced);
      if (stroke[stroke.length - 1] !== last) stroke.push(last);
    }
    stroke.push(point);
  }

  // Evenly spaced, so a curve made of many short pieces costs the same as a few long ones.
  function samplePath(path, spacing = 0.03) {
    const samples = [{ x: path[0][0], y: path[0][1] }];
    for (const { a, b, length } of segments([path.map(([x, y]) => ({ x, y }))])) {
      const steps = Math.ceil(length / spacing);
      for (let step = 1; step <= steps; step += 1) {
        const point = { x: a.x + (b.x - a.x) * step / steps, y: a.y + (b.y - a.y) * step / steps };
        const last = samples[samples.length - 1];
        if (Math.hypot(point.x - last.x, point.y - last.y) >= spacing * 0.99) samples.push(point);
      }
    }
    const [x, y] = path[path.length - 1];
    samples.push({ x, y });
    return samples;
  }

  // The same line with fewer pieces: no point dropped is further than 0.004 of the board from it.
  function simplify(path) {
    const a = path[0], b = path[path.length - 1];
    let far = 0, index = 0;
    for (let i = 1; i < path.length - 1; i += 1) {
      const distance = distanceToSegment(path[i], a, b);
      if (distance > far) { far = distance; index = i; }
    }
    if (far <= 0.004) return [a, b];
    return [...simplify(path.slice(0, index + 1)).slice(0, -1), ...simplify(path.slice(index))];
  }

  function distanceToSegment(point, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const fraction = lengthSquared ? clamp(((point.x-a.x)*dx + (point.y-a.y)*dy) / lengthSquared, 0, 1) : 0;
    return Math.hypot(point.x - (a.x + fraction * dx), point.y - (a.y + fraction * dy));
  }

  function segments(strokes) {
    const result = [];
    for (const stroke of strokes) {
      for (let index = 1; index < stroke.length; index++) {
        const a = stroke[index - 1];
        const b = stroke[index];
        if (![a?.x,a?.y,b?.x,b?.y].every(Number.isFinite)) continue;
        const length = Math.hypot(b.x-a.x,b.y-a.y);
        if (length > 0) result.push({a,b,length});
      }
    }
    return result;
  }

  // A good guided trace both covers the reference and stays near it. Coverage
  // alone accepts a dense scribble that happens to cross all reference points.
  // This is still a geometric practice score, not handwriting recognition,
  // pressure, direction, motor diagnosis, or proof of conventional writing.
  function traceMetrics(strokes, paths, tolerance = 0.13) {
    const drawn = segments(strokes || []);
    const components = paths.map(path => segments([path.map(([x,y]) => ({x,y}))]));
    const lengths = components.map(lines => lines.reduce((sum, line) => sum + line.length, 0));
    const guide = paths.flatMap((path, index) =>
      segments([simplify(path.map(([x, y]) => ({ x, y })))]).map(line => ({ ...line, index })));
    if (!drawn.length || !guide.length || lengths.some(length => !length)) {
      return { score: 0, precision: 0, hasInk: drawn.length > 0 };
    }
    const near = (point, lines) => lines.some(({a,b}) => distanceToSegment(point,a,b) <= tolerance);
    // Each separate guide component matters, including small marks such as the dot on i.
    const points = (strokes || []).flat().filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y));
    const dotRadius = Math.min(tolerance, 0.08);
    const componentRecall = paths.map((path, index) => {
      const samples = samplePath(path);
      // A tap can represent a tiny mark (such as the dot of i), but isolated
      // taps along a long path are not evidence that the path was traced.
      const dotLike = lengths[index] <= dotRadius;
      return samples.filter(point => dotLike
        ? points.some(p => Math.hypot(p.x-point.x, p.y-point.y) <= dotRadius)
        : near(point, drawn)).length / samples.length;
    });
    const travel = paths.map(() => 0);
    let tracedLength = 0;
    let closeLength = 0;
    for (const {a,b,length} of drawn) {
      const steps = Math.max(1, Math.ceil(length / 0.035));
      const weight = length / steps;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const point = { x: a.x + (b.x-a.x)*t, y: a.y + (b.y-a.y)*t };
        tracedLength += weight;
        // Credit a piece of ink to just one component. Three horizontal bars
        // passing near the stem of E cannot supply the stem's missing movement.
        let nearest = -1;
        let distance = Infinity;
        for (const line of guide) {
          const d = distanceToSegment(point, line.a, line.b);
          if (d < distance) {
            nearest = line.index;
            distance = d;
          }
        }
        if (distance <= tolerance) {
          closeLength += weight;
          travel[nearest] += weight;
        }
      }
    }
    // Allow several pen lifts, but do not let the tolerance radius turn
    // many almost stationary taps into a complete line. Dots can be taps.
    const support = lengths.map((length, i) => {
      if (length <= dotRadius) return 1;
      const ratio = travel[i] / length;
      return ratio ? Math.min(1, 2 * ratio, 1.8 / ratio) : 0;
    });
    const precision = tracedLength > 0 ? closeLength / tracedLength : 0;
    const guideLength = lengths.reduce((sum, length) => sum + length, 0);
    // Excessive backtracking or oscillation is not equivalent to following a guide.
    const efficiency = Math.min(1, 1.8 * guideLength / tracedLength);
    return {
      score: Math.min(...componentRecall, ...support, precision, efficiency),
      precision,
      // How much of the guide was traced, however many times.
      covered: Math.min(...componentRecall, ...lengths.map((length, i) => length <= dotRadius ? 1 : Math.min(1, 2 * travel[i] / length))),
      hasInk: true,
      insufficient: tracedLength < guideLength * 0.05
    };
  }

  // Equally spaced points along the strokes, each keeping its own direction.
  function spaced(strokes, step) {
    return strokes.map(stroke => {
      const points = [stroke[0]];
      let left = step;
      for (const { a, b, length } of segments([stroke])) {
        let at = left;
        for (; at <= length; at += step) {
          points.push({ x: a.x + (b.x - a.x) * at / length, y: a.y + (b.y - a.y) * at / length });
        }
        left = at - length;
      }
      return points;
    });
  }

  // Average distance between two drawings followed side by side from start to end.
  function pathDistance(a, b) {
    const centre = (points) => {
      const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
      const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
      return points.map(p => ({ x: p.x - x, y: p.y - y }));
    };
    const from = centre(a), to = centre(b);
    // For each point of b: the lowest sum of distances so far, and how many it adds up.
    const sums = new Float64Array(to.length).fill(Infinity), counts = new Float64Array(to.length);
    for (let i = 0; i < from.length; i += 1) {
      let diagonal = i ? Infinity : 0, diagonalCount = 0;
      for (let j = 0; j < to.length; j += 1) {
        let sum = diagonal, count = diagonalCount;
        if (sums[j] < sum) { sum = sums[j]; count = counts[j]; }
        if (j && sums[j - 1] < sum) { sum = sums[j - 1]; count = counts[j - 1]; }
        diagonal = sums[j];
        diagonalCount = counts[j];
        const dx = from[i].x - to[j].x, dy = from[i].y - to[j].y;
        sums[j] = sum + Math.sqrt(dx * dx + dy * dy);
        counts[j] = count + 1;
      }
    }
    return sums[to.length - 1] / counts[to.length - 1];
  }

  // Staying near the guide is not enough for a letter: a circle stays near an l. Follow the whole
  // path as well. A shaky hand averages under 0.04 of the board; another letter, over 0.055, except
  // pairs as alike as li and le. Up to three strokes may come in any order and direction.
  // A false start left on the board does not count against the letter.
  function followsPath(strokes, paths, limit = 0.05, extras = true) {
    const length = stroke => segments([stroke]).reduce((sum, line) => sum + line.length, 0);
    const main = list => list.filter(stroke => length(stroke) > 0.12);
    const guide = main(paths.map(path => path.map(([x, y]) => ({ x, y }))));
    const drawn = main(strokes || []);
    if (!guide.length || !drawn.length) return false;
    const pieces = list => spaced(list, list.reduce((sum, stroke) => sum + length(stroke), 0) / 64);
    const model = pieces(guide).flat();
    const ink = pieces(drawn);
    const reversed = stroke => [...stroke].reverse();
    if (ink.length > 3) {
      const choices = [ink, ...(!extras || ink.length > 12 ? [] : ink.map((_, skipped) => ink.filter((_, index) => index !== skipped)))];
      return choices.some(choice =>
        [choice.flat(), reversed(choice.flat())].some(points => pathDistance(points, model) <= limit));
    }
    const arrange = (rest, points) => (points.length > 0 && (extras || !rest.length) && pathDistance(points, model) <= limit) ||
      rest.some((stroke, index) => [stroke, reversed(stroke)].some(turned =>
        arrange(rest.filter((_, other) => other !== index), [...points, ...turned])));
    return arrange(ink, []);
  }

  // Average gap between two drawings in any order, counting lines that run in different directions.
  // Unlike pathDistance, going over the same line twice costs nothing.
  function lineGap(a, b) {
    const oriented = strokes => {
      const points = strokes.flatMap(stroke => stroke.map((point, index) => {
        const from = stroke[Math.max(0, index - 1)], to = stroke[Math.min(stroke.length - 1, index + 1)];
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
        return { x: point.x, y: point.y, dx: (to.x - from.x) / length, dy: (to.y - from.y) / length };
      }));
      // The middle of the area, not the average point: a part drawn twice must not pull it aside.
      const middle = values => (Math.min(...values) + Math.max(...values)) / 2;
      const x = middle(points.map(p => p.x)), y = middle(points.map(p => p.y));
      return points.map(p => ({ ...p, x: p.x - x, y: p.y - y }));
    };
    const from = oriented(a), to = oriented(b);
    const gap = (points, others) => points.reduce((sum, p) => sum + others.reduce((best, q) =>
      Math.min(best, Math.hypot(p.x - q.x, p.y - q.y) + 0.15 * (1 - Math.abs(p.dx * q.dx + p.dy * q.dy))), Infinity), 0) / points.length;
    return Math.max(gap(from, to), gap(to, from));
  }

  const lengthOf = stroke => segments([stroke]).reduce((sum, line) => sum + line.length, 0);
  // Small children often lift the finger every centimetre. Pieces that touch are one stroke.
  const joined = strokes => strokes.reduce((chains, stroke) => {
    const last = chains[chains.length - 1];
    const touch = (p, q) => p && q && Math.hypot(p.x - q.x, p.y - q.y) <= 0.06;
    if (last && touch(last[last.length - 1], stroke[0])) chains[chains.length - 1] = [...last, ...stroke];
    else if (last && touch(stroke[stroke.length - 1], last[0])) chains[chains.length - 1] = [...stroke, ...last];
    else chains.push(stroke);
    return chains;
  }, []);
  const totalLength = strokes => strokes.reduce((sum, stroke) => sum + lengthOf(stroke), 0);

  // Ink much longer than the guide went over it again or wandered around it: then only lineGap decides.
  const wanders = (strokes, guide, most = 1.5) => totalLength(strokes) > most * totalLength(guide);
  const guideOf = paths => paths.map(path => path.map(([x, y]) => ({ x, y })));
  // Everything drawn, then without accidental touches.
  const choicesOf = (strokes) => [0, 0.12]
    .map(least => (strokes || []).filter(stroke => lengthOf(stroke) > least))
    .filter((choice, index, all) => choice.length && choice.length !== all[index - 1]?.length);
  // Going over the right part again must not dilute a wrong line: the ink away from the guide
  // counts by its own length, not as a share of everything drawn.
  const strays = (ink, guide) => {
    const lines = segments(guide);
    return segments(ink).reduce((sum, { a, b, length }) => {
      const steps = Math.max(1, Math.ceil(length / 0.02));
      let away = 0;
      for (let i = 0; i < steps; i += 1) {
        const t = (i + 0.5) / steps, point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        if (lines.every(line => distanceToSegment(point, line.a, line.b) > 0.1)) away += length / steps;
      }
      return sum + away;
    }, 0) > 0.15 * totalLength(guide);
  };
  // Up to six times or so: denser hatching has no direction left to compare.
  const goesOver = (ink, guide, limit = 0.05) => {
    const step = totalLength(guide) / 64;
    return !strays(ink, guide) && totalLength(ink) <= 7 * totalLength(guide) && lineGap(spaced(ink, Math.max(step, totalLength(ink) / 192)), spaced(guide, step)) <= limit;
  };

  // A trail is one line. Going back over it is fine at this age; a second line is not.
  function followsTrail(strokes, paths) {
    const guide = guideOf(paths);
    return choicesOf(strokes).some(ink => goesOver(ink, guide) ||
      (!wanders(ink, guide) && followsPath(ink, paths, 0.06, false)));
  }

  // A cursive letter may also be gone over again.
  function followsCursive(strokes, paths) {
    const guide = guideOf(paths);
    return (!wanders(strokes, guide, 2.2) && followsPath(strokes, paths)) || choicesOf(strokes).some(ink => goesOver(ink, guide, 0.04));
  }

  // Print letters are made of straight lines, drawn in any order and direction. Here an extra line
  // matters: it turns an I into a T. Only accidental touches are set aside.
  function followsLines(strokes, paths) {
    const guide = paths.flatMap(path => path.slice(1).map(([x, y], index) =>
      [{ x: path[index][0], y: path[index][1] }, { x, y }]));
    const step = totalLength(guide) / 64;
    const lines = spaced(guide, step);
    const middle = points => ({
      x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
      y: points.reduce((sum, p) => sum + p.y, 0) / points.length
    });
    const model = middle(lines.flat());
    return choicesOf(strokes).some(choice => {
      if (goesOver(choice, guide)) return true;
      if (wanders(choice, guide)) return false;
      const ink = spaced(choice, Math.max(step, totalLength(choice) / 96));
      const points = ink.flat(), centre = middle(points);
      const apart = (p, q) => Math.hypot(p.x - centre.x - q.x + model.x, p.y - centre.y - q.y + model.y);
      const arrange = (rest, done) => rest.length
        ? rest.some((line, index) => [line, [...line].reverse()].some(turned =>
          (done.length || apart(points[0], turned[0]) < 0.25) &&
          arrange(rest.filter((_, other) => other !== index), [...done, ...turned])))
        : apart(points[points.length - 1], done[done.length - 1]) < 0.25 && pathDistance(points, done) <= 0.06;
      return arrange(lines, []);
    });
  }

  // Ink refused before may still be on the board. Judge the whole board, then only what is new.
  // Ask to clear it when something there is wrong, not when a good trace is still incomplete.
  function judgeTrace(scene, paths, tolerance, threshold, { follows, hint, message, prepare = strokes => [strokes] }) {
    const judge = (strokes) => {
      const verdicts = prepare(strokes).map(judgeInk);
      return verdicts.find(verdict => verdict.matched) ?? verdicts[0];
    };
    const judgeInk = (ink) => {
      // Tracing a line twice or three times covers it just as well: the shape is checked on its own.
      const { precision, covered = 0, hasInk, insufficient } = traceMetrics(ink, paths, tolerance);
      const score = Math.min(precision, covered);
      const refuse = (retryMessage, wrong) => ({
        score, matched: false, wrong, retryMessage, outcome: !hasInk || insufficient ? 'inconclusive' : 'retry'
      });
      if (!hasInk) return refuse('Faça um traço no caminho.', false);
      if (precision < threshold) return refuse('Trace mais perto da linha.', !insufficient);
      if (covered < threshold) return refuse('Tente completar o caminho.', false);
      const whole = joined(ink);
      return follows(ink, paths) || (whole.length < ink.length && follows(whole, paths))
        ? { score, matched: true, outcome: 'matched' }
        : refuse(hint, true);
    };
    const earlier = scene.checkedInk?.strokes === scene.strokes ? scene.checkedInk : { count: 0, wrong: false };
    let verdict = judge(scene.strokes);
    if (!verdict.matched && earlier.count && scene.strokes.length > earlier.count) {
      const fresh = judge(scene.strokes.slice(earlier.count));
      if (fresh.matched) verdict = fresh;
    }
    if (!verdict.matched) {
      verdict.retryMessage = earlier.wrong ? 'Toque em Limpar e tente de novo.' : message ?? verdict.retryMessage;
    }
    scene.checkedInk = { strokes: scene.strokes, count: scene.strokes.length, wrong: Boolean(verdict.wrong) };
    return verdict;
  }

  function coverage(strokes, paths, tolerance = 0.13) {
    return traceMetrics(strokes, paths, tolerance).score;
  }

  // Describe only geometric observations, never handwriting ability or stroke order.
  function assessTrace(strokes, paths, tolerance, threshold) {
    const { score, precision, hasInk, insufficient } = traceMetrics(strokes, paths, tolerance);
    if (score >= threshold) return { score, precision, outcome: 'matched' };
    const retryMessage = !hasInk
      ? 'Faça um traço no caminho.'
      : precision < threshold
        ? 'Trace mais perto da linha.'
        : 'Tente completar o caminho.';
    return { score, precision, retryMessage, outcome: !hasInk || insufficient ? 'inconclusive' : 'retry' };
  }

  window.AprincarTraceTools = {
    clamp,
    toPixels,
    smoothPaths,
    drawGuide,
    drawStartCue,
    normalizePoint,
    writingLayout,
    resizeTraceBoard,
    bindTraceInput,
    configureTraceActions,
    appendPoint,
    coverage,
    followsPath,
    followsCursive,
    followsTrail,
    followsLines,
    judgeTrace,
    assessTrace
  };
})();
