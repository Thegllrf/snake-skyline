// Chick costume. The face and graduation accessories are drawn above this layer.
(() => {
  'use strict';
  const ink = '#291833';
  const wing = new Path2D('M-8 -18 Q7 -32 27 -26 Q45 -21 63 -47 C73 -55 83 -38 66 -17 C87 -28 85 -5 63 4 C80 5 73 24 49 26 Q19 33 -8 18 Z');
  const feather = new Path2D('M0 -15 Q15 -27 29 -20 Q47 -16 64 -36 Q58 -9 32 -7 Q58 -5 66 -10 Q60 3 35 5 Q50 10 58 9 Q41 24 8 11Z');
  const sheen = new Path2D('M9 -11 Q19 -16 29 -12');
  const foot = new Path2D('M-10 -9 Q-6 -18 6 -13 L22 -4 C38 5 29 17 16 10 C18 23 2 25 -3 12 C-11 22 -24 17 -20 7 Z');
  const web = new Path2D('M-6 -8 Q-3 -13 5 -8 L22 1 Q28 6 17 4 L10 2 Q12 16 4 9 L-2 3 Q-16 14 -13 4 Z');

  const fluff = new Path2D('M-17 -5 Q-11 9 -2 0 Q7 12 17 -5');
  let feathers;
  // A strip of eight feather pairs shares one raster. Straight runs need
  // only one draw call per strip, and corners can still rotate individually.
  function makeFeathers() {
    feathers = document.createElement('canvas');
    feathers.width = 42;
    feathers.height = 49 * 8;
    const ctx = feathers.getContext('2d');
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.translate(21, 14);
    for (let i = 0; i < 8; i++) {
      stroke(ctx, fluff, '#efae30', 5);
      ctx.translate(0, -5);
      stroke(ctx, fluff, '#fffde3', 5);
      ctx.translate(0, 54);
    }
  }
  const bib = new Path2D('M-31 -9 Q-21 -29 0 -27 Q27 -26 32 -8 Q39 12 19 17 Q7 32 -5 22 Q-20 25 -21 14 Q-37 10 -31 -9');
  function draw(ctx, path, color, width = 0) {
    ctx.fillStyle = color;
    ctx.fill(path);
    if (width) stroke(ctx, path, ink, width);
  }
  function stroke(ctx, path, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }

  window.drawChick = (ctx, points, unit, time = 0) => {
    if (points.length < 2 || unit <= 0) return;
    const scale = unit / 100, track = [];
    let length = 0;
    for (const point of points) {
      const x = point.x / scale, y = point.y / scale;
      if (track.length) {
        const last = track[track.length - 1];
        const distance = Math.hypot(x - last.x, y - last.y);
        if (distance < 0.01) continue;
        length += distance;
        const a = track[track.length - 2];
        if (a && ((x === last.x && x === a.x && (y - last.y) * (last.y - a.y) > 0) ||
                  (y === last.y && y === a.y && (x - last.x) * (last.x - a.x) > 0))) {
          last.x = x; last.y = y; last.d = length;
          continue;
        }
      }
      track.push({ x, y, d: length });
    }
    if (length < 1) return;

    // Interpolate along the centreline so the wings and feet do not pop at corners.
    let cursor = 1;
    function sample(d) {
      d = Math.max(0, Math.min(d, length));
      while (cursor > 1 && track[cursor - 1].d > d) --cursor;
      while (track[cursor].d < d) ++cursor;
      const a = track[cursor - 1], b = track[cursor];
      const f = (d - a.d) / (b.d - a.d);
      return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f};
    }
    function place(p, a, b) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(a.x - b.x, b.y - a.y));
    }

    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineCap = ctx.lineJoin = 'round';
    const stride = Math.sin(time / 92);
    const start = Math.min(84, length * 0.29);
    const end = length - Math.min(79, length * 0.29);
    const chest = sample(start), rump = sample(end), tip = sample(length);

    place(tip, rump, tip);
    ctx.scale(1, Math.hypot(tip.x - rump.x, tip.y - rump.y) / 79);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const swing = stride * side;
      const shin = new Path2D();
      shin.moveTo(14, -72);
      shin.lineTo(17 + swing * 5, -32);
      shin.lineTo(22, swing * 9);
      stroke(ctx, shin, ink, 21);
      stroke(ctx, shin, '#ff9024', 11);
      ctx.translate(21, 9 * swing);
      ctx.rotate(swing * 0.26 - 0.1);
      draw(ctx, foot, '#ff671a', 5);
      draw(ctx, web, '#ffb539');
      ctx.restore();
    }
    ctx.restore();

    const body = new Path2D();
    body.moveTo(chest.x, chest.y);
    for (const point of track) {
      if (point.d > start && point.d < end) body.lineTo(point.x, point.y);
    }
    body.lineTo(rump.x, rump.y);
    stroke(ctx, body, ink, 88);
    stroke(ctx, body, '#ee8d17', 78);
    stroke(ctx, body, '#ffc424', 68);
    stroke(ctx, body, '#ffec51', 55);
    stroke(ctx, body, '#fff49c', 34);

    if (!feathers) makeFeathers();
    for (let d = start + 56; d < end + 20;) {
      const a = sample(d - 12), segment = cursor;
      place(sample(d), a, sample(d + 12));
      const limit = Math.min(end + 20, track[cursor].d - 12);
      const count = segment === cursor ? Math.max(1, Math.min(8, Math.ceil((limit - d) / 49))) : 1;
      const span = 49 * count;
      ctx.drawImage(feathers, 0, 0, 42, span, -21, -14, 42, span);
      ctx.restore();
      d += span;
    }

    place(chest, track[0], chest);
    const m = ctx.getTransform();
    const next = sample(start + 55);
    const turn = ((next.x - chest.x) * m.a + (next.y - chest.y) * m.b)
      / (55 * Math.hypot(m.a, m.b));
    for (const side of [-1, 1]) {
      ctx.save();
      const dx = side * m.a, dy = side * m.b;
      const roomX = dx > 0 ? ctx.canvas.width - m.e : m.e;
      const roomY = dy > 0 ? ctx.canvas.height - m.f : m.f;
      const room = Math.min(1, roomX / (104 * Math.abs(dx)), roomY / (104 * Math.abs(dy)));
      ctx.scale(side * Math.max(0.43, Math.min(room, 1 - side * turn * 0.55)), 1);
      ctx.translate(23, 14);
      ctx.rotate(0.34 + 0.33 * Math.sin(time / 102));
      draw(ctx, wing, '#ffbc18', 5.8);
      draw(ctx, feather, '#fff168');
      stroke(ctx, sheen, '#fffde3', 6);
      ctx.restore();
    }
    draw(ctx, bib, '#fffce0');
    ctx.restore();
    ctx.restore();
  };
})();
