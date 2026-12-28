// A 28-pixel walk cycle. Cache the eight poses, including the moving cane.
(() => {
  'use strict';
  const palette = {
    k: '#241736', w: '#fffdf4', i: '#e0eaff', c: '#a6b0d5',
    f: '#ffdaa6', s: '#f69974', r: '#ff7885', b: '#993354',
    p: '#ff99d7', h: '#ffdef1', m: '#e4519c', a: '#9c60d8',
    v: '#60358e', y: '#ffe678', o: '#d88131', l: '#bcf5ff'
  };
  const hair = [
    '..kkkkk',
    '.kwwwwwk',
    'kwwwwiwik',
    'kwiwiicikkkkkkk',
    '.kicccmiwwwwwwwkk',
    '..kcmmwwwwwwwwwwik',
    '...kpywiwwwwiiwwwik',
    '..kwwwwwwiiicciiwick',
    '.kwiwwiiccffffffccck',
    '.kwiiccfffffffffffsk',
    '.kwicfffffffffffffsk',
    '.kcckfffffffffffffsk',
    '.kfsfrrfffffffffrrsk',
    '..kskfrrfffbffbfrrk',
    '..kwkksfffffbbffsk',
    '...k..kkssssssssk',
    '........kkkkkkkk'
  ];
  const glasses = [
    '.....kkkk...kkkk',
    'kkkkklwwlk.klwwlk',
    '....kwfklkkkwfklk',
    '....klfklk.klfklk',
    '....klfflk.klfflk',
    '.....kkkk...kkkk'
  ];
  const dress = [
    '....kkkkkkkkkk',
    '...kpphwwwwhppk',
    '..kpppphwahpppmppk',
    '..kpppppmypppmmppk',
    '.kpppmpppmppmmkkk',
    '.kpppmpppypppmk',
    'kmmmmmhhpphhmmmk',
    'kvaavvaaavvaavvk',
    '.kkkkkkkkkkkkkk'
  ];
  const shoe = ['kwwk', 'kcckk', 'kbbrbk', 'kkkkkk'];
  const arm = ['.kkk', 'kphpk', 'kppmk', 'kmmmk', 'kffsk', '.kkk'];
  const cane = [
    '..kkk', '.kyyyyk', 'kyookyk', 'kkkkyok', '...kyok', '...kyok',
    '...kyok', '...kyok', '...kyok', '...kyok', '...kokk', '...kkk'
  ];
  const hand = ['..kkk', 'kpfffk', 'mpffsk', '..kkk'];
  let strip;
  function pose(frame, pixels, colors) {
    function stamp(rows, x, y) {
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          const color = colors[row[i]];
          if (!color) continue;
          const offset = 4 * ((y + j) * pixels.width + 28 * frame + x + i);
          pixels.data.set(color, offset);
        }
      });
    }
    const stride = [2, 1, 0, -1, -2, -1, 0, 1][frame];
    const bob = frame % 4 === 2 ? 0 : 1;
    const lift = frame > 0 && frame < 4 ? 1 : 0;
    const reach = Math.round(stride / 2);
    stamp(shoe, 12 + stride, 24 - lift);
    stamp(shoe, 6 - stride, 24 - (frame > 4 ? 1 : 0));
    stamp(dress, 3, 15 + bob);
    stamp(arm, 4 + reach, 16 + bob);
    stamp(cane, 19 + reach, 16 - lift);
    stamp(hand, 16 + reach, 17 - lift);
    stamp(hair, 1, bob);
    stamp(glasses, 3, 7 + bob);
  }

  function makeStrip() {
    // Upload all eight poses at once, avoiding hundreds of tiny fills per pose.
    strip = document.createElement('canvas');
    strip.width = 28 * 8;
    strip.height = 28;
    const ctx = strip.getContext('2d');
    const pixels = ctx.createImageData(strip.width, strip.height);
    const colors = {};
    for (const [key, hex] of Object.entries(palette)) {
      const rgb = parseInt(hex.slice(1), 16);
      colors[key] = [rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255];
    }
    for (let i = 0; i < 8; i++) pose(i, pixels, colors);
    ctx.putImageData(pixels, 0, 0);
  }

  window.drawGrandma = (ctx, x, y, size, time = 0, facing = 1) => {
    if (size <= 0) return;
    const frame = Math.floor(time / 145) & 7;
    if (!strip) makeStrip();
    ctx.save();
    ctx.translate(x, y);
    if (facing < 0) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(strip, frame * 28, 0, 28, 28, -size / 2, -size / 2, size, size);
    ctx.restore();
  };
})();
