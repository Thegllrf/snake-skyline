(() => {
  'use strict';

  const ink = '#101329', cream = '#fffce2';

  function tile(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  function blit(ctx, canvas, x, y, scale) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(canvas, x, y, canvas.width * scale, canvas.height * scale);
    ctx.restore();
  }

  function plane(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
  }

  function box(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function body(ctx, x, y, size, index) {
    plane(ctx, x, y, size / 20);
    box(ctx, '#063b32', -9.8, -8, 19.6, 16);
    box(ctx, '#063b32', -8, -9.8, 16, 19.6);
    box(ctx, '#16985d', -9, -7, 18, 14);
    box(ctx, '#16985d', -7, -9, 14, 18);
    box(ctx, '#46cc54', -8, -7, 15, 14);
    box(ctx, index % 2 ? '#9aef48' : '#83e844', -8, -7, 14, 11);
    box(ctx, '#d8ffa1', -7, -8, 13, 2);
    box(ctx, '#edffd9', -7, -6, 3, 3);
    box(ctx, '#b5fa61', -3, -5, 3, 2);
    box(ctx, '#51ba45', 4, 1, 2, 2);
    ctx.restore();
  }

  // Local character coordinates: one grid cell is 100 units, feet point down.
  const sleeve = new Path2D('M13 -16 Q27 -30 42 -18 L68 -5 L57 24 L24 16 Z');
  const cuff = new Path2D('M56 -6 L47 18');
  const forearm = new Path2D('M43 4 L66 15 L80 -13');
  const fist = new Path2D('M-13 6 Q-19 -3 -11 -11 Q0 -18 11 -11 Q18 -3 12 8 Q7 16 -7 13 Z');
  const knuckle = new Path2D('M-9 -3 Q-3 -8 1 -3');
  const shoe = new Path2D('M-15 -10 L10 -10 L21 -3 Q35 -2 33 12 L-14 12 Z');
  const sole = new Path2D('M-14 6 H33 V14 H-14 Z');
  const laces = new Path2D('M-9 -4 H2 L10 3 L20 -1');
  const waist = new Path2D('M-35 -12 H35 V12 Q31 25 0 23 Q-31 25 -35 12 Z');
  const chest = new Path2D('M-35 14 V-10 Q-34 -25 0 -22 Q34 -25 35 -10 V14');
  const collar = new Path2D('M-22 -19 Q0 3 22 -19 L22 -7 Q0 14 -22 -7 Z');
  const bolt = new Path2D('M-3 0 H11 L2 12 H12 L-8 34 L-4 20 H-13 Z');

  function line(ctx, path, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
  function patch(ctx, path, color, width = 5) {
    ctx.fillStyle = color;
    ctx.fill(path);
    if (width) line(ctx, path, ink, width);
  }

  const armor = new Path2D('M13 -24 L42 -34 L66 -19 L69 11 L48 26 L14 17Z');
  const gauntlet = new Path2D('M57 9 L62 -20 L78 -34 L94 -24 L99 -4 L81 22 L68 21Z');
  const boot = new Path2D('M-16 -40 H16 L17 -11 L34 -3 L36 14 H-18Z');
  const plate = new Path2D('M-41 -18 L-19 -24 L0 -15 L19 -24 L41 -18 L32 21 L0 35 L-32 21Z');
  const tie = new Path2D('M-11 -13 H11 L6 -1 L11 40 L0 53 L-11 40 L-6 -1Z');
  const lapel = new Path2D('M-22 -24 L-36 -6 L-26 -2 L-34 6 L0 65 L34 6 L26 -2 L36 -6 L22 -24Z');
  const buttonhole = new Path2D('M-23 -22 L0 -10 L23 -22 L0 53Z');
  const leather = new Path2D('M-14 -13 L11 -13 Q13 -5 26 -4 Q34 -4 35 10 H-15Z');
  const cyan = '#38f4ff', gold = '#ffcf58', steel = '#a7b6eb';
  const shoulderLight = new Path2D('M20 -22 L42 -31 L61 -18 L42 -18 L22 -8Z');
  const cuffShadow = new Path2D('M59 6 L69 -21 L86 -19 L72 12Z');
  const cuffLight = new Path2D('M75 -23 L86 -14');
  const watchHands = new Path2D('M2 -3 V2 H6');
  const polish = new Path2D('M10 0 Q18 4 25 2');
  const trim = new Path2D('M-32 -12 L0 6 L32 -12');
  const epaulet = new Path2D('M18 -13Q33 -42 59 -23L65 -4L48 6L19 2Z');
  const fringe = new Path2D('M34 0V13M45 -3V15M55 -7V10');
  const ribbon = new Path2D('M-31 -21L0 7L31 -21V-4L0 26L-31 -4Z');
  const medal = new Path2D('M0 -1L6 10L18 11L9 20L12 32L0 26L-12 32L-9 20L-18 11L-6 10Z');
  const ruby = '#b92345', sun = '#ffdb3b';

  function rivet(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function mechArm(ctx) {
    line(ctx, forearm, ink, 37);
    patch(ctx, armor, '#4764de');
    patch(ctx, shoulderLight, '#e2f4ff', 0);
    box(ctx, '#feb445', 41, -12, 14, 9);
    patch(ctx, gauntlet, steel);
    patch(ctx, cuffShadow, '#36498b', 0);
    line(ctx, cuffLight, '#fff', 5);
    rivet(ctx, 68, 11, 13, ink);
    rivet(ctx, 68, 11, 8, cyan);
    rivet(ctx, 68, 10, 4, '#fff');
  }

  function suitArm(ctx, side) {
    line(ctx, forearm, gold, 34);
    line(ctx, forearm, ink, 29);
    line(ctx, forearm, '#303653', 16);
    ctx.translate(74, -2);
    ctx.rotate(0.42);
    box(ctx, cream, -13, -11, 26, 11);
    if (side > 0) {
      box(ctx, gold, -15, -2, 30, 10);
      rivet(ctx, 2, 2, 13, gold);
      rivet(ctx, 2, 2, 8, ink);
      line(ctx, watchHands, cream, 2);
    }
    ctx.translate(0, -24);
    patch(ctx, fist, '#ffca8b');
    line(ctx, knuckle, '#fff2d0', 5);
  }

  function galaArm(ctx) {
    line(ctx, forearm, ink, 36);
    line(ctx, forearm, '#e98c24', 28);
    line(ctx, forearm, sun, 18);
    patch(ctx, epaulet, '#ffed8d', 4);
    line(ctx, fringe, '#71311f', 9);
    line(ctx, fringe, sun, 5);
    ctx.translate(80, -17);
    ctx.rotate(.4);
    box(ctx, ruby, -15, 8, 30, 10);
    patch(ctx, fist, cream, 4);
    line(ctx, knuckle, '#f2be50', 4);
  }

  function arm(ctx, side, swing, room, skin) {
    ctx.save();
    ctx.scale(side * room, 1);
    ctx.translate(26, 0);
    ctx.rotate(-0.22 + side * 0.19 * swing);
    ctx.translate(-26, 0);
    if (skin === 'mecha') mechArm(ctx);
    else if (skin === 'ceo') suitArm(ctx, side);
    else if (skin === 'laureate') galaArm(ctx);
    else {
      line(ctx, forearm, ink, 29);
      line(ctx, forearm, '#ed9965', 19);
      line(ctx, forearm, '#ffcc94', 13);
      patch(ctx, sleeve, '#1dcb88');
      line(ctx, cuff, cream, 7);
      ctx.translate(80, -16);
      patch(ctx, fist, '#ffca8b');
      line(ctx, knuckle, '#fff0bb', 5);
    }
    ctx.restore();
  }

  function leg(ctx, side, swing, skin) {
    ctx.save();
    ctx.scale(side, 1);
    const kick = side * swing;
    const shin = new Path2D();
    shin.moveTo(14, -97);
    shin.lineTo(22 + kick * 6, -51);
    shin.lineTo(20, -7 + kick * 6);
    if (skin === 'mecha') {
      line(ctx, shin, ink, 41);
      line(ctx, shin, steel, 31);
      line(ctx, shin, '#3f518f', 14);
      rivet(ctx, 22 + kick * 6, -51, 18, ink);
      rivet(ctx, 22 + kick * 6, -51, 11, cyan);
      rivet(ctx, 22 + kick * 6, -51, 6, '#fff');
    } else if (skin === 'laureate') {
      line(ctx, shin, ink, 38);
      line(ctx, shin, '#e89229', 30);
      line(ctx, shin, sun, 19);
      line(ctx, shin, '#fffbd5', 6);
    } else if (skin === 'ceo') {
      line(ctx, shin, '#d9ac59', 36);
      line(ctx, shin, ink, 31);
      line(ctx, shin, '#373b50', 16);
    } else {
      line(ctx, shin, ink, 39);
      line(ctx, shin, '#354eaf', 28);
      line(ctx, shin, '#547ce5', 13);
    }
    ctx.translate(20, kick * 6);
    ctx.rotate(-0.10 + kick * 0.12);
    if (skin === 'mecha') {
      patch(ctx, boot, '#516bde');
      box(ctx, '#b3d2ff', -12, -35, 23, 12);
      box(ctx, cyan, -12, -17, 23, 6);
      box(ctx, '#ff963e', -13, 5, 44, 7);
    } else if (skin === 'laureate') {
      patch(ctx, leather, ruby);
      box(ctx, sun, -7, -12, 16, 12);
      box(ctx, cream, -5, -10, 7, 5);
      patch(ctx, sole, '#ffd738', 3);
    } else if (skin === 'ceo') {
      patch(ctx, leather, '#090c1f');
      line(ctx, leather, '#ffda7a', 2.7);
      line(ctx, polish, '#fff0cf', 4);
      box(ctx, '#ac7039', -14, 9, 48, 5);
    } else {
      box(ctx, cream, -12, -22, 24, 15);
      box(ctx, '#fe5553', -12, -20, 24, 4);
      patch(ctx, shoe, '#ff4946');
      line(ctx, laces, cream, 5);
      patch(ctx, sole, cream, 3);
    }
    ctx.restore();
  }

  function outfit(ctx, path, skin) {
    ctx.save();
    line(ctx, path, ink, 82);
    if (skin === 'mecha') {
      line(ctx, path, '#354585', 72);
      line(ctx, path, cyan, 54);
      ctx.lineCap = 'butt';
      ctx.setLineDash([44, 12]);
      line(ctx, path, steel, 74);
      line(ctx, path, '#5777f3', 57);
      line(ctx, path, '#233567', 25);
      ctx.setLineDash([26, 30]);
      ctx.lineDashOffset = -9;
      line(ctx, path, cyan, 10);
    } else if (skin === 'laureate') {
      line(ctx, path, '#cc6321', 74);
      line(ctx, path, sun, 66);
      line(ctx, path, '#fffea7', 54);
      line(ctx, path, '#ffb421', 40);
      line(ctx, path, '#ffdc39', 30);
      ctx.setLineDash([1, 42]);
      line(ctx, path, '#f28a1f', 21);
      line(ctx, path, '#fff8ce', 12);
    } else if (skin === 'ceo') {
      line(ctx, path, gold, 76);
      line(ctx, path, '#171a31', 68);
      line(ctx, path, '#505368', 48);
      line(ctx, path, '#242739', 44);
      line(ctx, path, ink, 6);
      ctx.setLineDash([1, 39]);
      line(ctx, path, gold, 10);
    } else {
      line(ctx, path, '#078769', 72);
      line(ctx, path, '#29d998', 60);
      line(ctx, path, '#41e69e', 43);
      ctx.lineCap = 'butt';
      ctx.setLineDash([13, 40]);
      ctx.lineDashOffset = 18;
      line(ctx, path, '#baffce', 64);
    }
    ctx.restore();
  }

  function bodice(ctx, skin, bend) {
    if (skin === 'mecha') {
      patch(ctx, plate, '#4560d4');
      line(ctx, trim, '#eef6ff', 8);
      rivet(ctx, 0, 7, 19, ink);
      rivet(ctx, 0, 7, 14, cyan);
      rivet(ctx, 0, 7, 8, '#fff');
    } else if (skin === 'laureate') {
      patch(ctx, chest, '#ffdc39', 0);
      patch(ctx, ribbon, ruby, 3);
      patch(ctx, medal, '#fffaba', 3);
      rivet(ctx, 0, 16, 6, '#f75c2f');
    } else if (skin === 'ceo') {
      ctx.scale(1, 1 - Math.abs(bend) * 0.5);
      patch(ctx, chest, '#191d33');
      patch(ctx, lapel, '#4c5165', 3);
      patch(ctx, buttonhole, '#fffcf4', 0);
      patch(ctx, tie, '#f22f4b', 2);
      box(ctx, '#ff8888', -7, -10, 10, 4);
      box(ctx, gold, -6, 24, 13, 4);
    } else {
      patch(ctx, chest, '#29d998', 0);
      patch(ctx, collar, cream, 3);
      ctx.translate(0, 9);
      ctx.scale(1, 1 - Math.abs(bend) * 0.4);
      patch(ctx, bolt, '#ffe350', 3);
    }
  }

  function person(ctx, points, unit, time = 0, skin = 'classic') {
    if (skin === 'chick') return window.drawChick(ctx, points, unit, time);
    if (points.length < 2 || unit <= 0) return;
    const scale = unit / 100;
    const walk = Math.sin(time / 94);
    // Interpolated cells can coincide at a freshly grown tail. Accumulate
    // actual distances so the limbs stay the same length around a corner.
    const track = [];
    let length = 0;
    for (const point of points) {
      const x = point.x / scale, y = point.y / scale;
      const prev = track[track.length - 1];
      if (prev) {
        const gap = Math.hypot(x - prev.x, y - prev.y);
        if (gap < 0.01) continue;
        length += gap;
        // Collapse grid runs before stroking the same path in several layers.
        const a = track[track.length - 2];
        if (a && ((x === prev.x && x === a.x && (y - prev.y) * (prev.y - a.y) > 0) ||
                  (y === prev.y && y === a.y && (x - prev.x) * (prev.x - a.x) > 0))) {
          prev.x = x; prev.y = y; prev.d = length;
          continue;
        }
      }
      track.push({x, y, d: length});
    }
    if (length < 1) return;
    function at(distance) {
      const d = Math.max(0, Math.min(length, distance));
      let i = 1;
      while (track[i].d < d) i++;
      const a = track[i - 1], b = track[i], f = (d - a.d) / (b.d - a.d);
      return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f};
    }
    function along(origin, a, b) {
      ctx.save();
      ctx.translate(origin.x, origin.y);
      ctx.rotate(Math.atan2(a.x - b.x, b.y - a.y));
    }
    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineJoin = ctx.lineCap = 'round';
    const start = Math.min(104, length * 0.32);
    const end = length - Math.min(102, length * 0.32);
    const shoulders = at(start), hip = at(end), feet = at(length);

    along(feet, hip, feet);
    ctx.scale(1, Math.hypot(hip.x - feet.x, hip.y - feet.y) / 100);
    leg(ctx, -1, walk, skin);
    leg(ctx, 1, walk, skin);
    ctx.restore();

    // All costumes follow the same uninterrupted path through the grid.
    const shirt = new Path2D();
    shirt.moveTo(shoulders.x, shoulders.y);
    for (const p of track) if (p.d > start && p.d < end) shirt.lineTo(p.x, p.y);
    shirt.lineTo(hip.x, hip.y);
    outfit(ctx, shirt, skin);

    along(hip, hip, feet);
    patch(ctx, waist, skin === 'ceo' ? '#30364e' : skin === 'laureate' ? sun : '#435fd2');
    box(ctx, skin === 'laureate' ? ruby : ink, -34, -8, 68, 11);
    box(ctx, skin === 'mecha' ? cyan : '#ffcc4a', -9, -11, 18, 15);
    box(ctx, ink, -5, -7, 10, 7);
    ctx.restore();

    const neck = new Path2D();
    neck.moveTo(track[0].x, track[0].y);
    neck.lineTo(shoulders.x, shoulders.y);
    line(ctx, neck, ink, 38);
    line(ctx, neck, skin === 'mecha' ? steel : '#ffb781', 28);
    along(shoulders, track[0], shoulders);
    // Tuck each raised arm when sliding along a wall or turning into the shirt.
    const transform = ctx.getTransform();
    const tangent = at(start + 60);
    const bend = ((tangent.x - shoulders.x) * transform.a +
                  (tangent.y - shoulders.y) * transform.b) /
                  (60 * Math.hypot(transform.a, transform.b));
    for (const side of [-1, 1]) {
      const dx = side * transform.a, dy = side * transform.b;
      const roomX = dx > 0 ? ctx.canvas.width - transform.e : transform.e;
      const roomY = dy > 0 ? ctx.canvas.height - transform.f : transform.f;
      const room = Math.min(1, roomX / (96 * Math.abs(dx)), roomY / (96 * Math.abs(dy)));
      arm(ctx, side, walk, Math.max(0.5, Math.min(room, 1 - side * bend * 0.35)), skin);
    }
    bodice(ctx, skin, bend);
    ctx.restore();
    ctx.restore();
  }

  // Trace the head in the supplied photograph's original 408 × 537 space.
  const outline = new Path2D(`
    M 97 320 Q 91 318 87 294 Q 80 268 87 252
    L 84 239 Q 55 206 83 166 L 69 141 L 93 141
    Q 98 117 127 116 L 109 94 L 142 100 L 134 77 L 154 88
    Q 166 72 184 70 Q 221 36 257 62 Q 278 72 284 97
    Q 311 110 316 148 L 329 181 L 323 187 L 332 213 L 324 213
    Q 327 237 306 266 L 298 280 Q 297 300 290 326
    L 280 351 Q 272 374 245 388 Q 234 407 206 406
    Q 148 406 125 365 Q 110 348 105 320 Z`);

  // Anchor the bite to the original lip line, opening farther below than above.
  const bite = new Path2D(`
    M -53 -7 C -55 -30 -17 -27 0 -25
    C 18 -27 55 -30 53 -7 C 51 16 33 42 0 42
    C -33 42 -51 16 -53 -7 Z`);
  const teeth = new Path2D('M-45 -32 H45 L40 -15 Q0 -7 -40 -15 Z');
  const tongue = new Path2D('M-39 41 Q-32 10 0 19 Q32 10 39 41 L0 49 Z');

  function chomp(ctx, open) {
    ctx.save();
    ctx.translate(203, 351 + 2 * open);
    ctx.rotate(0.045);
    ctx.scale(0.68 + 0.32 * open, open);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#813c39';
    ctx.stroke(bite);
    ctx.fillStyle = '#2d1020';
    ctx.fill(bite);
    ctx.clip(bite);
    ctx.fillStyle = '#fffbed';
    ctx.fill(teeth);
    ctx.fillStyle = '#ff6677';
    ctx.fill(tongue);
    ctx.restore();
  }

  function portrait(ctx, x, y, size, image, graduated) {
    plane(ctx, x, y, size / 278);
    ctx.translate(-197, -228);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 33;
    ctx.strokeStyle = ink;
    ctx.stroke(outline);
    ctx.lineWidth = 21;
    ctx.strokeStyle = cream;
    ctx.stroke(outline);
    ctx.fillStyle = '#94ec49';
    ctx.fill(outline);
    if (image && image.complete !== false && image.naturalWidth !== 0) {
      ctx.clip(outline);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, 408, 537);
    }
    ctx.restore();
    if (graduated) {
      ctx.save();
      ctx.translate(x + size * 0.045, y - size * 0.54);
      ctx.rotate(0.1);
      cap(ctx, 0, 0, size * 1.31);
      ctx.restore();
    }
  }

  // Bake the photo mask, sticker borders, costume and hat once per combination.
  // One photo, five costumes and two cap states, regardless of zoom or bite size.
  const faces = new Map();
  let lastImage;
  function head(ctx, x, y, size, image, graduated, open = 0, skin = 'classic', decorate) {
    if (!image || image.complete === false || image.naturalWidth === 0) {
      portrait(ctx, x, y, size, null, graduated);
      return;
    }
    if (lastImage !== image) {
      faces.clear();
      lastImage = image;
    }
    const key = skin + (graduated ? '-cap' : '');
    let face = faces.get(key);
    if (!face) {
      face = tile(256, 296);
      const layer = face.getContext('2d');
      portrait(layer, 128, 160, 160, image, graduated);
      if (decorate) decorate(layer, 128, 160, 160, graduated, skin);
      if (faces.size >= 10) faces.clear();
      faces.set(key, face);
    }
    const scale = size / 160;
    blit(ctx, face, x - 128 * scale, y - size, scale);
    // The lips are entirely inside the portrait. Animate only this small overlay.
    if (open > 0) {
      plane(ctx, x, y, size / 278);
      ctx.translate(-197, -228);
      chomp(ctx, Math.min(1, open));
      ctx.restore();
    }
  }

  const mortarboard = new Path2D(`
    M -16 -3 L 0 -9 L 16 -3 L 16 -1 L 9 2 L 9 6 L 5 6
    L 5 7 L -5 7 L -5 6 L -9 6 L -9 2 L -16 -1 Z`);

  function cap(ctx, x, y, size) {
    plane(ctx, x, y, size / 34);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke(mortarboard);
    ctx.strokeStyle = cream;
    ctx.lineWidth = 1.6;
    ctx.stroke(mortarboard);
    ctx.fillStyle = ink;
    ctx.fill(mortarboard);
    ctx.fillStyle = '#494a7c';
    ctx.fill(new Path2D('M-15 -3 L0 -8 L15 -3 L0 2Z'));
    box(ctx, '#343b69', -8, 3, 4, 2);
    box(ctx, '#7173a9', -7, 3, 2, 2);
    ctx.strokeStyle = '#ffb92e';
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(12, -0.5);
    ctx.lineTo(12, 6);
    ctx.stroke();
    box(ctx, '#fff188', -1.5, -4.2, 3, 2);
    box(ctx, '#ff962d', 10, 5, 4, 5);
    box(ctx, '#ffe66f', 10, 5, 2, 4);
    ctx.restore();
  }

  function diploma(ctx) {
    ctx.save();
    ctx.rotate(-Math.PI / 6);
    box(ctx, ink, -16, -7, 32, 14);
    box(ctx, '#e49334', -15, -6, 30, 12);
    box(ctx, '#ffda82', -14, -6, 28, 10);
    box(ctx, cream, -14, -5, 28, 7);
    box(ctx, '#fff', -13, -4, 26, 2);
    box(ctx, '#fff0a4', -16, -4, 3, 9);
    box(ctx, '#b86825', -15, -3, 2, 6);
    box(ctx, '#fffce2', 12, -5, 3, 9);
    box(ctx, '#d79235', 13, -3, 2, 6);
    box(ctx, '#d82146', -3, -7, 6, 14);
    box(ctx, '#ff5464', -2, -6, 3, 6);
    ctx.restore();
    ctx.fillStyle = '#ff3559';
    ctx.fill(new Path2D('M-2 2 L-7 13 L-3 12 L-2 15 L1 7 L4 14 L6 11 L10 11 L4 1Z'));
    box(ctx, '#99193d', -3, 0, 8, 7);
    box(ctx, '#ff3b46', -4, -1, 8, 7);
    box(ctx, '#ffdf62', -2, 1, 4, 3);
  }

  const lv = new Path2D(`
    M-10 -11 H1 V-9 H-2 L-6 10 H2 L6 5 H8 L5 13 H-15 V11 H-12 L-7 -9 H-10 Z
    M-5 -15 H6 V-13 H3 L6 -1 L13 -13 H10 V-15 H18 V-13 H16 L5 6 H3 L-2 -13 H-5 Z`);

  function sparkle(ctx, x, y, r) {
    box(ctx, '#fff3be', x - r, y - 0.65, r * 2, 1.3);
    box(ctx, '#fff3be', x - 0.65, y - r, 1.3, r * 2);
  }

  function paintFood(ctx, x, y, size, kind) {
    plane(ctx, x, y, size / 36);
    ctx.shadowColor = kind === 'diploma' ? '#ff8d3880' : '#ffcb4470';
    ctx.shadowBlur = size * 0.12;
    const gold = ctx.createLinearGradient(0, -14, 2, 15);
    gold.addColorStop(0, '#ffbd45');
    gold.addColorStop(0.36, '#fff4b4');
    gold.addColorStop(0.68, '#ffcf48');
    gold.addColorStop(1, '#ffa134');
    ctx.fillStyle = ctx.strokeStyle = gold;
    if (kind === 'diploma') {
      diploma(ctx);
    } else if (kind === 'Chanel' || kind === 'Gucci') {
      const g = kind === 'Gucci';
      ctx.lineWidth = g ? 3.0 : 3.8;
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(sign, 1);
        if (g) {
          ctx.translate(-6, 0);
          ctx.rotate(-0.38 * sign);
          ctx.translate(6, 0);
        }
        ctx.beginPath();
        ctx.arc(g ? -6 : -4.6, 0, g ? 9.3 : 10.4, g ? 0.1 : 0.57,
                Math.PI * 2 - (g ? 0.58 : 0.57));
        if (g) {
          ctx.moveTo(4.5, 0.6);
          ctx.lineTo(-2, 0.6);
        }
        ctx.stroke();
        ctx.restore();
      }
    } else if (kind === 'Dior') {
      ctx.font = 'bold 25px "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Dior', 0, 1, 36);
    } else {
      ctx.fill(lv);
    }
    ctx.shadowBlur = 0;
    sparkle(ctx, -14, -12, 3);
    sparkle(ctx, 13, 11, 2.7);
    ctx.restore();
  }

  // The glow (especially on the ribbon and scroll) is expensive to blur every
  // frame. Cache one padded transparent tile per item, shared by both boards.
  const icons = new Map(), foods = ['LV', 'Chanel', 'Gucci', 'Dior', 'diploma'];
  function food(ctx, x, y, size, kind) {
    if (size <= 0) return;
    if (!foods.includes(kind)) kind = 'LV';
    let icon = icons.get(kind);
    if (!icon) {
      icon = tile(144, 144);
      paintFood(icon.getContext('2d'), 72, 72, 96, kind);
      icons.set(kind, icon);
    }
    const r = size * .75;
    blit(ctx, icon, x - r, y - r, size / 96);
  }

  window.Art = {body, person, head, food, cap};
})();

// The ring is tied to simulated time, so pausing also freezes the countdown.
window.Art.bonus = function(ctx,x,y,unit,cols,rows,target,t) {
  const cx=Math.max(.63,Math.min(cols-.63,x+.5))*unit;
  const cy=Math.max(.67,Math.min(rows-.67,y+.5))*unit;
  const color=target.remaining>3000?'#ffd75c':'#ff677a';
  ctx.save();
  ctx.translate(cx,cy);
  ctx.lineWidth=Math.max(1.6,unit*.069);
  ctx.beginPath();ctx.arc(0,0,unit*.61,0,2*Math.PI);
  ctx.fillStyle='#763669';ctx.fill();
  ctx.strokeStyle='#3c3d70';ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,unit*.61,-Math.PI/2,-Math.PI/2+2*Math.PI*target.remaining/10000);
  ctx.strokeStyle=color;ctx.stroke();
  drawGrandma(ctx,0,0,unit*1.28,t,target.facing);
  const size=Math.max(9,Math.round(unit*.36));
  const dx=x>cols-1.65?-unit*.54:unit*.54;
  const dy=y<.8?unit*.51:-unit*.51;
  ctx.font='900 '+size+'px Menlo, monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=color;
  ctx.fillRect(dx-size*.84,dy-size*.59,size*1.68,size*1.2);
  ctx.fillStyle='#141639';ctx.fillText('+5',dx,dy+.4);
  ctx.restore();
};
