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

  function normalizePoint(pointer, bounds) {
    return {
      x: clamp((pointer.x - bounds.left) / bounds.width, 0, 1),
      y: clamp((pointer.y - bounds.top) / bounds.height, 0, 1),
      t: Date.now()
    };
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
  function coverage(strokes, paths, tolerance = 0.13) {
    const drawn = segments(strokes || []);
    const guide = segments(paths.map(stroke => stroke.map(([x,y]) => ({x,y}))));
    const targets = samplePaths(paths);
    if (!drawn.length || !guide.length || !targets.length) return 0;
    const near = (point, lines) => lines.some(({a,b}) => distanceToSegment(point,a,b) <= tolerance);
    const recall = targets.filter(point => near(point, drawn)).length / targets.length;
    let tracedLength = 0;
    let closeLength = 0;
    for (const {a,b,length} of drawn) {
      const steps = Math.max(1, Math.ceil(length / 0.035));
      const weight = length / steps;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const point = { x: a.x + (b.x-a.x)*t, y: a.y + (b.y-a.y)*t };
        tracedLength += weight;
        if (near(point, guide)) closeLength += weight;
      }
    }
    const precision = tracedLength > 0 ? closeLength / tracedLength : 0;
    return Math.min(recall, precision);
  }

  window.AprincarTraceTools = {
    clamp,
    toPixels,
    drawGuide,
    normalizePoint,
    coverage
  };
})();
