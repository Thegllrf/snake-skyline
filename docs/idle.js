// Attract mode. All motion is derived from the frame clock, never from a game tick.
(() => {
  'use strict';
  const ink = '#191338', cream = '#fff6dc', yellow = '#ffdd55';
  const paths = new Map();
  const clamp = n => Math.max(0, Math.min(1, n));
  function ease(n) {
    const p = clamp(n);
    return p * p * (3 - 2 * p);
  }
  function place(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
  }
  function shape(ctx, d, fill, edge = ink, width = 3) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    const path = paths.get(d);
    if (fill) {ctx.fillStyle = fill; ctx.fill(path);}
    if (edge) {ctx.strokeStyle = edge; ctx.lineWidth = width; ctx.stroke(path);}
  }
  function box(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function star(ctx, x, y, r, color = cream) {
    box(ctx, color, x - r, y - r / 4, 2 * r, r / 2);
    box(ctx, color, x - r / 4, y - r, r / 2, 2 * r);
  }
  function heart(ctx, x, y, size, color) {
    place(ctx, x, y, size / 14);
    shape(ctx, 'M-7 -4H-5V-6H-2V-4H2V-6H5V-4H7V1H5V3H3V5H1V7H-1V5H-3V3H-5V1H-7Z', color, '#7b164c', 1);
    box(ctx, '#fff3e9', -5, -3, 3, 2);
    ctx.restore();
  }

  const bags = [
    ['LV', '#8a4123', '#f6a84f'],
    ['Chanel', '#262039', '#ff8aaf'],
    ['Gucci', '#13564f', '#67d7ae']
  ];
  function handbag(ctx, x, y, size, n, t) {
    if (size < 1) return;
    const [brand, leather, trim] = bags[n];
    place(ctx, x, y, size / 88);
    ctx.rotate(Math.sin(t / 230) * .065);
    const handle = 'M-20 -9V-23C-20 -49 20 -49 20 -23V-9';
    shape(ctx, handle, null, ink, 10);
    shape(ctx, handle, null, trim, 5);
    shape(ctx, 'M-33 -19H33L41 32L36 38H-36L-41 32Z', leather, ink, 5);
    shape(ctx, 'M-33 -17H33L38 31H-38Z', null, trim, 3);
    shape(ctx, 'M-33 -16H33L34 -7H-34Z', trim, null);
    for (const dx of [-22, 18]) box(ctx, yellow, dx, -21, 5, 12);
    box(ctx, cream, -31, -14, 15, 2);
    box(ctx, '#ffdd9f', -30, 33, 60, 2);
    Art.food(ctx, 0, 12, 38, brand);
    star(ctx, 40, -27, 7 + 3 * Math.sin(t / 75), yellow);
    star(ctx, -45, 9, 5 + 2 * Math.cos(t / 90));
    ctx.restore();
  }

  function medicalCard(ctx, x, y, size, angle) {
    if (size < 1) return;
    place(ctx, x, y, size / 58);
    ctx.rotate(angle);
    shape(ctx, 'M-24 -18H24L28 -14V14L24 18H-24L-28 14V-14Z', '#fffcea', ink, 4);
    box(ctx, '#54cdd7', -27, -14, 54, 6);
    box(ctx, '#f14a6c', -21, 1, 17, 6);
    box(ctx, '#f14a6c', -15, -5, 6, 18);
    box(ctx, '#466893', 2, -2, 19, 4);
    box(ctx, '#91a4cf', 2, 6, 13, 3);
    ctx.restore();
  }

  // Original host portrait, with headphones, studio mic and a live tally light.
  function stream(ctx, x, y, size, t) {
    if (size < 1) return;
    place(ctx, x, y, size / 100);
    shape(ctx, 'M-45 -44H45L52 -37V38L46 44H-46L-52 38V-37Z', '#7238a7', ink, 7);
    shape(ctx, 'M-45 -44H45L52 -37V38L46 44H-46L-52 38V-37Z', null, '#ff9ad2', 3);
    star(ctx, -42, 4, 4, '#ffdc85');
    star(ctx, 40, -14, 5, '#ffadf2');
    star(ctx, 42, 21, 3, cream);
    ctx.save();
    ctx.translate(4, 1.25 * Math.sin(t / 170));
    shape(ctx, 'M-32 36Q-33 29 -29 2Q-36 -37 0 -37Q30 -38 29 -4L34 37Z', '#352153');
    shape(ctx, 'M-32 40Q-32 26 -18 23L-8 20H9L20 23Q32 26 32 40Z', '#fc70ac');
    shape(ctx, 'M-11 14V21L-2 34L9 21V14Z', '#ffc48c');
    shape(ctx, 'M-19 24L-9 19L-2 34L9 19L18 24L10 32L-2 39L-12 32Z', cream, ink, 2);
    shape(ctx, 'M-24 -9Q-25 -29 -5 -30Q21 -34 21 -6Q20 15 -3 19Q-23 16 -24 -9Z', '#ffd29b');
    shape(ctx, 'M-27 7Q-36 -34 -2 -35Q29 -36 26 0Q9 -5 4 -20Q-5 -7 -23 -7Z', '#492766', ink, 2);
    shape(ctx, 'M-20 -19Q-10 -31 5 -28Q-5 -25 -9 -20Z', '#9367bb', null);
    for (const dx of [-16, 3]) {
      ctx.save();
      ctx.translate(dx, -3);
      if (t % 1850 > 1650 && dx > 0) shape(ctx, 'M-1 3L3 0L7 3', null, ink, 2.5);
      else {
        shape(ctx, 'M-2 -2H6V4L4 6H0V0Z', ink, null);
        box(ctx, cream, 1, -1, 2.5, 2.5);
      }
      box(ctx, '#ff8b86', -3, 8, 8, 3);
      ctx.restore();
    }
    shape(ctx, 'M-9 6H1Q-4 16 -9 6Z', '#ff597d', '#963543', 1.5);
    shape(ctx, 'M-28 -5Q-31 -39 -2 -39Q27 -39 27 -6', null, ink, 8);
    shape(ctx, 'M-28 -5Q-31 -39 -2 -39Q27 -39 27 -6', null, '#ff9ddc', 4);
    for (const dx of [-28, 24]) {
      ctx.save();
      ctx.translate(dx, 0);
      shape(ctx, 'M-5 -7Q0 -12 5 -7V6Q0 11 -5 6Z', '#fd7bbb', ink, 2.5);
      box(ctx, '#ffe1f4', -3, -4, 3, 8);
      ctx.restore();
    }
    star(ctx, 16, -17, 5, yellow);
    ctx.restore();
    shape(ctx, 'M-45 39L-22 28V20', null, ink, 5);
    shape(ctx, 'M-45 39L-22 28V20', null, '#c3b6ee', 2);
    shape(ctx, 'M-31 16Q-31 8 -24 8Q-17 8 -17 16V22Q-17 29 -24 29Q-31 29 -31 22Z', '#42436c');
    box(ctx, '#dbdaff', -28, 13, 8, 3);
    box(ctx, '#bfaddd', -28, 19, 8, 2);
    box(ctx, ink, -56, -48, 40, 17);
    box(ctx, '#f33570', -55, -47, 38, 15);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '900 13px monospace';
    ctx.fillText('LIVE', -36, -35, 35);
    ctx.restore();
  }

  function sendLove(ctx, x, y, end, u, t) {
    for (let i = 0; i < 33; i++) {
      const p = (t - 160 - i * 102) / 1050;
      if (p < 0 || p > 1) continue;
      const arc = Math.sin(p * Math.PI);
      const height = .5 + .72 * Math.sin(i * 23);
      const hx = x + (end - x) * p;
      const hy = y + (.42 - .64 * p - arc * height) * u;
      const r = (.27 + (i % 4) * .086) * u * Math.sqrt(arc);
      heart(ctx, hx, hy, r, ['#ff5685', '#ff2758', '#ffa7d8'][i % 3]);
    }
  }

  function payout(ctx, x, y, u, t) {
    if (t < 0) return;
    for (let i = 0; i < 12; i++) {
      const p = (t - i * 62) / 880;
      if (p <= 0 || p >= 1) continue;
      const r = u * .29 * Math.sin(p * Math.PI);
      const dx = x + (i % 2 ? 1 : -1) * (.1 + (i % 5) * .1 + p) * u;
      const dy = y + (p * p * 2.4 - p * 1.8) * u;
      star(ctx, dx, dy, r * .6, i % 3 ? yellow : cream);
    }
    const pop = ease(t / 160) * (1 - ease((t - 1460) / 270));
    if (!pop) return;
    place(ctx, x, y - .83 * u, pop);
    ctx.font = '900 ' + Math.max(11, u * .37) + 'px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, u * .105);
    ctx.strokeStyle = ink;
    ctx.fillStyle = '#ffdf69';
    ctx.strokeText('刷到医药费啦！+5', 0, 0, 3.7 * u);
    ctx.fillText('刷到医药费啦！+5', 0, 0, 3.7 * u);
    ctx.restore();
  }

  // The title and action row are HTML overlays and move independently on phones.
  let portrait;
  window.drawIdle = (ctx, game, cell, now, skin = 'classic', face) => {
    const w = game.cols * cell, h = game.rows * cell;
    if (w <= 0 || h <= 0) return;
    if (!face && !portrait) { portrait = new Image(); portrait.src = 'head.jpg'; }
    const origin = ctx.canvas.getBoundingClientRect().top;
    const logo = document.getElementById('logo')?.getBoundingClientRect();
    const buttons = document.getElementById('choices')?.getBoundingClientRect();
    const top = logo?.height ? logo.bottom - origin + 5 : .34 * h;
    const bottom = buttons?.height ? buttons.top - origin - 4 : .69 * h;
    const u = Math.min(w * (h > w ? .084 : .076), (bottom - top) / 3.15);
    if (u <= 0) return;
    const center = (bottom + top) / 2;
    const phase = now % 12000;
    const shopping = phase < 3900, grandma = !shopping && phase < 7400;
    const t = shopping ? phase % 1300 : phase - (grandma ? 3900 : 7400);
    const bite = shopping ? 940 : 1450;
    const reach = shopping || grandma ? ease((t - bite + 600) / 490) * (1 - ease((t - bite) / 300)) : 0;
    const open = shopping || grandma ? ease((t - bite + 255) / 195) * (1 - ease((t - bite) / 210)) : 0;
    const x = w * (.458 + .035 * Math.sin(now * Math.PI / 2000) + .091 * reach);
    const beat = phase * Math.PI / 6000;
    const y = center + u * (.07 + .065 * Math.sin(beat * 9));
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    for (let i = 0; (shopping || grandma) && i < 4; i++) {
      const p = (now / 1500 + i / 4) % 1;
      const r = u * .048 * Math.sin(p * Math.PI);
      box(ctx, '#ffeba1', x + (.81 + p * 1.9) * u - r, y - r, r * 2, r * 2);
    }
    const body = Array.from({length: 7}, (_, i) => ({
      x: x - i * Math.min(.93 * u, (x - .079 * w) / 6),
      y: y + Math.min(1, i * .45) * u * .35 * Math.sin(beat * 7 - i * 1.2)
    }));
    Art.person(ctx, body, u, beat * 20 * 94, skin);
    const head = u * (1.48 + .12 * open);
    Outfits.head(ctx, x, y, head, face || portrait, false, open, skin);
    window.Trinkets?.draw(ctx,body,u,now,open);
    const mouthX = x + head * .035, mouthY = y + head * .44;
    if (shopping) {
      const fly = ease((t - 580) / 370);
      const pop = phase < 1300 ? 1 : ease(t / 245);
      const bx = (.78 - .055 * t / 950) * w;
      handbag(ctx, bx + (mouthX - bx) * fly, center + (mouthY - center) * fly,
        1.68 * u * (1 - fly) * pop, Math.floor(phase / 1300), t);
    } else if (grandma) {
      const appear = ease(t / 330) * (1 - ease((t - 3150) / 345));
      const jump = Math.sin(Math.PI * clamp((t - 1260) / 570));
      const gx = (.822 - .056 * ease(t / 1260) + .105 * ease((t - 1600) / 1700)) * w;
      if (appear) drawGrandma(ctx, gx, center + (.24 - jump * .39) * u, u * 2.08 * appear, t, t < 1720 ? -1 : 1);
      const fly = ease((t - 830) / 640);
      const cx = gx - .91 * u, cy = center + .38 * u;
      medicalCard(ctx, cx + (mouthX - cx) * fly, cy + (mouthY - cy) * fly,
        u * .98 * (1 - fly) * appear, -.17 + fly * .6);
      payout(ctx, .704 * w, center - u * .2, u, t - 1490);
    } else {
      const show = ease(t / 335) * (1 - ease((t - 4110) / 300));
      const screen = .805 * w;
      stream(ctx, screen, center, 2.44 * u * show, t);
      sendLove(ctx, x + .39 * u, y, screen - .78 * u, u, t);
      if (t > 4410) handbag(ctx, .78 * w, center, 1.68 * u * ease((t - 4410) / 190), 0, t - 4600);
    }
    ctx.restore();
  };
})();
