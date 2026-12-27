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

  function drawGuide(graphics, paths, bounds, color, alpha = 0.28, width = 12) {
    const pixels = toPixels(paths, bounds);
    graphics.lineStyle(width, color, alpha);
    for (const stroke of pixels) {
      if (stroke.length < 2) continue;
      graphics.beginPath();
      graphics.moveTo(stroke[0].x, stroke[0].y);
      for (let index = 1; index < stroke.length; index += 1) {
        graphics.lineTo(stroke[index].x, stroke[index].y);
      }
      graphics.strokePath();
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
  function writingLayout(layout, withReference = false, compactLandscape = false) {
    const stage = layout.stage;
    const actualHeight = stage.bottom - stage.top;
    const compactSide = compactLandscape && !layout.portrait && actualHeight >= 100 && actualHeight < 140;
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
      const width = Math.min(availableWidth, height * (withReference ? 1.75 : compactSide ? 4 : 2.4));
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

  function samplePaths(paths, samplesPerSegment = 8) {
    const samples = [];
    for (const stroke of paths) {
      for (let index = 1; index < stroke.length; index += 1) {
        const [x1, y1] = stroke[index - 1];
        const [x2, y2] = stroke[index];
        for (let step = 0; step <= samplesPerSegment; step += 1) {
          const t = step / samplesPerSegment;
          samples.push({
            x: x1 + (x2 - x1) * t,
            y: y1 + (y2 - y1) * t
          });
        }
      }
    }
    return samples;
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
    const guide = components.flatMap((lines, index) => lines.map(line => ({ ...line, index })));
    if (!drawn.length || !guide.length || lengths.some(length => !length)) {
      return { score: 0, precision: 0, hasInk: drawn.length > 0 };
    }
    const near = (point, lines) => lines.some(({a,b}) => distanceToSegment(point,a,b) <= tolerance);
    // Each separate guide component matters, including small marks such as the dot on i.
    const points = (strokes || []).flat().filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y));
    const dotRadius = Math.min(tolerance, 0.08);
    const componentRecall = paths.map((path, index) => {
      const samples = samplePaths([path]);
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
    const guideLength = guide.reduce((sum, segment) => sum + segment.length, 0);
    // Excessive backtracking or oscillation is not equivalent to following a guide.
    const efficiency = Math.min(1, 1.8 * guideLength / tracedLength);
    return {
      score: Math.min(...componentRecall, ...support, precision, efficiency),
      precision,
      hasInk: true,
      insufficient: tracedLength < guideLength * 0.05
    };
  }

  function coverage(strokes, paths, tolerance = 0.13) {
    return traceMetrics(strokes, paths, tolerance).score;
  }

  // Describe only geometric observations, never handwriting ability or stroke order.
  function assessTrace(strokes, paths, tolerance, threshold) {
    const { score, precision, hasInk, insufficient } = traceMetrics(strokes, paths, tolerance);
    if (score >= threshold) return { score, outcome: 'matched' };
    const retryMessage = !hasInk
      ? 'Faça um traço no caminho.'
      : precision < threshold
        ? 'Trace mais perto da linha.'
        : 'Tente completar o caminho.';
    return { score, retryMessage, outcome: !hasInk || insufficient ? 'inconclusive' : 'retry' };
  }

  window.AprincarTraceTools = {
    clamp,
    toPixels,
    drawGuide,
    drawStartCue,
    normalizePoint,
    writingLayout,
    appendPoint,
    coverage,
    assessTrace
  };
})();
