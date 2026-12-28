// Directions in the queue stay in board coordinates, even when the paper turns.
(() => {
  'use strict';
  const order = ['up', 'right', 'down', 'left'];
  const arrows = {up:'↑', right:'→', down:'↓', left:'←'};
  const rotate = (dir, turns) => order[(order.indexOf(dir) + turns % 4 + 4) % 4];
  const horizontal = dir => dir === 'left' || dir === 'right';

  function preview(game) {
    return arrows[rotate(game.queue[0] || game.dir, game.revision)];
  }

  function turn(game, screenDir, carried) {
    const dir = rotate(screenDir, -(game.revision || 0));
    // Only a turn carried into the spin is editable. Straight cancels it.
    // An illegal reversal leaves it alone; fresh L turns still use both slots.
    if (carried && game.queue.length) {
      if (dir === rotate(game.dir, 2)) return null;
      if (dir === game.queue[0]) return dir;
      game.queue.length = 0;
      if (dir === game.dir) return dir;
    }
    return game.turn(dir) ? dir : null;
  }

  function swipe(finger, x, y, game, carried) {
    const dx = x - finger.x, dy = y - finger.y;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < 9) return null;
    finger.x = x;
    finger.y = y;
    finger.canPause = false;
    let across = ax > ay;
    if (finger.across === undefined) {
      // Near 45°, prefer the legal turn over repeating or reversing course.
      if (Math.max(ax, ay) <= 1.25 * Math.min(ax, ay)) {
        const heading = carried ? game.dir : game.queue.at(-1) || game.dir;
        across = !horizontal(rotate(heading, game.revision || 0));
      }
    } else {
      // Keep following the finger, but don't re-arm until it bends distinctly.
      if (across === finger.across || Math.max(ax, ay) < 1.65 * Math.min(ax, ay)) return null;
    }
    finger.across = across;
    return across ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  }

  const controls = {preview, turn, swipe};
  if (typeof window !== 'undefined') window.SnakeControls = controls;
  if (typeof module !== 'undefined' && module.exports) module.exports = controls;
})();
