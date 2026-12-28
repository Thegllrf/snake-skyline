(() => {
  'use strict';
  const boards = new WeakMap(), sprites = new Map();
  const direction = {right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1]};
  const dark = '#11112f', white = '#fffee9', gold = '#ffce42', pink = '#ff609f';

  // Each cell spans 16 sprite pixels. Leave space for ears, antenna and tongue.
  function sprite(name, paint) {
    if (!sprites.has(name)) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 32;
      const ctx = tile.getContext('2d');
      ctx.translate(16, 16);
      const rect = (color, x, y, w, h) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
      };
      const bevel = (color, x, y, w, h, r = 1) => {
        rect(color, x + r, y, w - 2 * r, h);
        rect(color, x, y + r, w, h - 2 * r);
      };
      paint(rect, bevel);
      sprites.set(name, tile);
    }
    return sprites.get(name);
  }

  function segment(robot, alternate) {
    return sprite((robot ? 'motor' : 'scale') + alternate, (rect, bevel) => {
      bevel(dark, -8, -8, 16, 16, 3);
      if (robot) {
        bevel('#e25336', -7, -7, 14, 14, 2);
        bevel(alternate ? '#ff922c' : '#ffb32e', -7, -7, 13, 12, 2);
        rect('#fff2a6', -5, -7, 10, 2);
        rect('#ffde66', -7, -5, 2, 8);
        bevel('#843449', -4, -4, 8, 8, 2);
        bevel('#362045', -3, -3, 6, 6);
        rect(alternate ? '#ff7186' : '#65fff5', -2, -2, 4, 4);
        rect(white, -2, -2, 2, 2);
      } else {
        bevel('#bc266f', -7, -7, 14, 14, 3);
        bevel(alternate ? '#ff5688' : '#ff81be', -7, -7, 13, 12, 3);
        rect('#ffd0dd', -4, -6, 6, 2);
        rect('#ffadd4', -6, -4, 2, 4);
        rect('#da367d', 1, 1, 3, 3);
        rect('#ffb6d7', 2, -2, 2, 2);
      }
    });
  }

  function robotFace(dir, bright, cap) {
    const [dx, dy] = direction[dir];
    return sprite('bot' + dir + bright + cap, (rect, bevel) => {
      if (!cap) {
        bevel('#ff496a', -3, -15, 6, 5);
        rect(bright ? white : '#ffadb4', -2, -14, 3, 2);
      }
      bevel(dark, -10, -9, 20, 18, 3);
      bevel('#8ba2db', -9, -8, 18, 16, 2);
      bevel(white, -9, -8, 18, 14, 2);
      if (!cap) rect('#a3b8e8', -1, -10, 2, 2);
      for (const x of [-12, 8]) {
        bevel(dark, x, -4, 4, 9);
        rect('#f2653b', x + 1, -3, 2, 7);
        rect(gold, x + 1, -3, 2, 4);
      }
      bevel('#192044', -8 + dx, -5 + dy, 16, 10);
      rect('#363673', -7 + dx, -5 + dy, 14, 1);
      for (const x of [-5, 2]) {
        const eyeX = x + 2 * dx;
        rect('#4bfafa', eyeX, -2 + 2 * dy, 3, 4);
        rect(white, eyeX, -2 + 2 * dy, 2, 2);
      }
      rect('#8493c6', -2 + dx, 5 + dy, 4, 1);
    });
  }

  function snakeFace(flick) {
    return sprite('snake' + flick, (rect, bevel) => {
      const tip = flick ? 15 : 13;
      bevel(dark, -9, -10, 19, 20, 4);
      bevel('#da3278', -8, -9, 17, 18, 3);
      bevel(pink, -8, -9, 16, 17, 3);
      bevel('#ffadd0', 4, -5, 5, 10, 2);
      for (const y of [-8, 1]) {
        bevel(dark, -5, y - 1, 10, 9, 2);
        bevel(white, -4, y, 8, 7);
        bevel(dark, -2, y + 1, 5, 5);
        rect(white, -1, y + 2, 2, 2);
        rect('#aa275f', 6, y + 3 + (y < 0 ? 2 : -2), 2, 2);
      }
      rect('#ffdce4', -7, -4, 2, 4);
      rect('#ff546c', 9, -1, tip - 10, 2);
      rect('#ff8298', tip - 2, -3, 2, 2);
      rect('#ff8298', tip - 2, 1, 2, 2);
    });
  }

  // The engine mutates its array and bonus in place, so keep a snapshot per board.
  function motion(canvas, game, now, animate, playback) {
    let state = boards.get(canvas);
    const {snake, bonus} = game, tick = game.moves.length;
    const changed = state?.game!==game || state.tick!==tick;
    if (changed) {
      const glide = animate && state?.game === game && tick === state.tick + 1;
      const previous = glide ? state.snake : null;
      state = {game, tick, start: playback?.start ?? now, previous, snake: snake.slice(),
        bonus: glide ? state.bonus : null, walk: glide ? state.walk : null};
      boards.set(canvas, state);
    }
    // Live targets follow the local race clock, independent of queued snake moves.
    if (changed || playback) {
      const last=state.bonus;
      if (!animate || !last || !bonus || last.wave!==bonus.wave) state.walk=null;
      else if (last.x!==bonus.x || last.y!==bonus.y) {
        state.walk=Math.abs(last.x-bonus.x)+Math.abs(last.y-bonus.y)===1
          ? {x:last.x,y:last.y,start:now} : null;
      }
      state.bonus=playback ? bonus : bonus && {...bonus};
    }
    if (!animate) state.previous = state.walk = null;
    return state;
  }

  function board(ctx, cols, rows, unit) {
    const w = cols * unit, h = rows * unit;
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#14193e');
    gradient.addColorStop(1, '#252052');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a3a8ff20';
    const line = Math.min(1, unit / 16);
    for (let i = 1; i < cols; i++) ctx.fillRect(i * unit, 0, line, h);
    for (let i = 1; i < rows; i++) ctx.fillRect(0, i * unit, w, line);
  }

  // The mini board only needs the countdown ring, without the main board's badge.
  function target(ctx, game, walk, unit, t, now) {
    const b = game.bonus;
    const blend = walk ? Math.max(0, 1 - (now - walk.start) / 210) : 0;
    const x = b.x + .5 + (blend ? (walk.x - b.x) * blend : 0);
    const y = b.y + .5 + (blend ? (walk.y - b.y) * blend : 0);
    const cx = Math.max(.67, Math.min(game.cols - .67, x)) * unit;
    const cy = Math.max(.67, Math.min(game.rows - .67, y)) * unit;
    const top = -Math.PI / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, unit * .62, 0, Math.PI * 2);
    ctx.fillStyle = '#763669';
    ctx.fill();
    ctx.lineWidth = Math.max(1.1, unit * .075);
    ctx.strokeStyle = '#554d89';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, unit * .62, top, top + Math.PI * 2 * b.remaining / 10000);
    ctx.strokeStyle = b.remaining > 3000 ? '#ffd75c' : '#ff677a';
    ctx.stroke();
    window.drawGrandma(ctx, cx, cy, unit * 1.26, t, b.facing);
  }

  window.paintOpponent = (canvas, game, now, isAI, reduced = false, playback) => {
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    const {cols, rows, snake, food, dir} = game;
    const graduated = playback ? playback.score>=10 : game.graduated;
    const unit = width / cols, animate = !reduced && game.state === 'playing';
    const state = motion(canvas, game, now, animate, playback);
    const t = animate ? now : 0;
    ctx.save();
    ctx.setTransform(w / width, 0, 0, h / (rows * unit), 0, 0);
    board(ctx, cols, rows, unit);
    if (food) window.Art.food(ctx, (food.x + .5) * unit, (food.y + .5) * unit, unit, food.kind);
    if (game.bonus) target(ctx, game, state.walk, unit, t, now);
    const step = playback?.step ?? Math.max(96, 190 - 4 * game.score);
    const fade = state.previous ? Math.max(0, 1 - (now - state.start) / step) : 0;
    const points = snake.map((p, i) => {
      const old = state.previous?.[i] || p;
      return {x: (p.x + .5 + (old.x - p.x) * fade) * unit,
              y: (p.y + .5 + (old.y - p.y) * fade) * unit};
    });
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isAI ? '#b34950' : '#c4286d';
    ctx.lineWidth = unit * .55;
    ctx.stroke();
    ctx.imageSmoothingEnabled = false;
    const tiles = [segment(isAI, false), segment(isAI, true)];
    for (let i = points.length - 1; i > 0; i--) {
      const {x, y} = points[i], r = i === points.length - 1 ? unit * .8 : unit;
      ctx.drawImage(tiles[i % 2], x - r, y - r, 2 * r, 2 * r);
    }
    const x = Math.max(.62 * unit, Math.min(width - .62 * unit, points[0].x));
    const y = Math.max((graduated ? .86 : .56) * unit, Math.min((rows - .56) * unit, points[0].y));
    const [dx, dy] = direction[dir];
    ctx.save();
    ctx.translate(x, y);
    if (isAI) {
      ctx.drawImage(robotFace(dir, t % 900 < 440, graduated), -unit, -unit, 2 * unit, 2 * unit);
    } else {
      ctx.rotate(Math.atan2(dy, dx));
      ctx.drawImage(snakeFace(t % 650 < 270), -unit, -unit, 2 * unit, 2 * unit);
    }
    ctx.restore();
    if (graduated) window.Art.cap(ctx, x, y - unit * .52, unit * 1.34);
    ctx.restore();
  };
})();
