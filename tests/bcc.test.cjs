const test = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../docs/engine.js');

const direction = {r:'right', u:'up', l:'left', d:'down'};
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function step(g, ch) {
  if (g.dir !== direction[ch]) assert(g.turn(direction[ch]));
  const event = g.step();
  if (g.bcc) {
    assert(g.bcc.x >= 0 && g.bcc.x < g.cols && g.bcc.y >= 0 && g.bcc.y < g.rows);
    for (const p of [g.food, g.bonus, ...g.snake]) if (p) assert(distance(g.bcc, p) > 0);
  }
  return event;
}

test('BCC warns for five steps, freezes on pause, chases and clips once on head contact', () => {
  const g = new Game(15, 17, 3094047485, 3);
  const moves = 'rrrrrdddruuuuulddddddddluurrrr';
  for (let attempt = 0; attempt < 2; attempt++) {
    g.start();
    for (const ch of moves.slice(0, 14)) {
      step(g, ch);
      assert.equal(g.bcc, null);
    }
    assert.equal(g.snake.length, 7);
    assert.equal(step(g, moves[14]), 'eat');
    assert.deepEqual(g.bcc, {x:10, y:14, warning:5, remaining:30});
    for (let i = 15; i < 20; i++) {
      step(g, moves[i]);
      assert.deepEqual(g.bcc, {x:10, y:14, warning:19-i, remaining:30});
    }
    g.pause();
    const paused = JSON.stringify(g);
    assert.equal(g.step(), null);
    assert.equal(JSON.stringify(g), paused);
    g.resume();
    step(g, moves[20]);
    assert.equal(g.bcc.x, 10);
    step(g, moves[21]);
    assert.deepEqual(g.bcc, {x:11, y:14, warning:0, remaining:28});
    step(g, moves[22]);
    assert.equal(g.snake.length, 8);
    const {x, y} = g.bcc;
    assert.equal(step(g, moves[23]), 'move');
    assert.deepEqual(g.snake[0], {x, y});
    assert.equal(g.bcc, null);
    assert.equal(g.snake.length, 5);
    assert.equal(g.bccHits, 1);
    assert.equal(g.bccLost, 3);
    assert.equal(g.score, 3);
    for (const ch of moves.slice(24)) step(g, ch);
    assert.equal(g.collision, 'wall');
    assert.equal(g.drawing().steps, moves.length - 1);
    const replay = {cols:15, rows:17, seed:g.seed, moves, score:3, rules:3};
    const verified = Game.verifiedGame(replay);
    assert.deepEqual(verified.snake, g.snake);
    assert.deepEqual(verified.drawing(), g.drawing());
    assert.equal(verified.bccHits, 1);
    // This turn goes through a clipped segment. Without BCC it hits the body.
    assert(!Game.verify({...replay, rules:2}));
    assert(!Game.verify({...replay, score:4}));
    assert(!Game.verify({...replay, cols:24, rows:14}));
    g.reset();
    assert.equal(g.bccHits + g.bccLost, 0);
  }
});

test('a pursuer can hit the body while the head takes a pickup', () => {
  for (const event of ['graduate', 'bonus']) {
    const g = new Game(15, 17, 3, 3);
    g.start();
    g.snake = Array.from({length:8}, (_, i) => ({x:7-i, y:8}));
    g.bcc = {x:7, y:7, warning:0, remaining:29};
    g.score = 9;
    if (event === 'bonus') g.bonus = {x:8, y:8, remaining:100, facing:1};
    else g.food = {x:8, y:8, kind:'diploma'};
    assert.equal(step(g, 'r'), event);
    assert.equal(g.score, event === 'bonus' ? 14 : 10);
    assert.equal(g.bonusCount, Number(event === 'bonus'));
    assert.equal(g.snake.length, 6);
    assert.equal(g.bccLost, 3);
    assert.equal(g.bcc, null);
    assert(g.graduated);
  }
});

test('BCC can miss the spawn roll, retry, time out and return after cooldown', () => {
  const g = new Game(15, 17, 2467420176, 3);
  const moves = 'rrrrrddddrruuuuldddllllllllllllurrruurrrrruuuuurddddddddddddlllllllluruuuuuuuuuuuldddddddrrrrruuuuuuuldddddluuuullldrrdddddddddddd';
  g.start();
  for (const ch of moves) {
    const before = g.bcc && {...g.bcc};
    step(g, ch);
    const tick = g.moves.length;
    if (tick === 16) assert.equal(g.snake.length, 8);
    if (tick < 40 || (tick >= 75 && tick < 120)) assert.equal(g.bcc, null);
    if (tick === 40 || tick === 120) assert.equal(g.bcc.warning, 5);
    if (tick > 45 && tick < 75) {
      assert.equal(g.bcc.remaining, 75 - tick);
      assert(distance(g.bcc, before) <= 1);
    }
  }
  assert.equal(g.bccHits, 0);
  assert(Game.verify(g));
});

test('food takes priority over BCC and bonuses on a nearly full board', () => {
  const g = new Game(15, 17, 1, 3);
  g.start();
  g.snake = Array.from({length:252}, (_, i) => ({x:i % 15, y:Math.floor(i / 15)})).reverse();
  g.food = {x:12, y:16, kind:'LV'};
  g.bcc = {x:13, y:16, warning:0, remaining:12};
  g.bonus = {x:14, y:16, remaining:1000, facing:1};
  assert.equal(step(g, 'r'), 'eat');
  assert.equal(g.bcc, null);
  assert.equal(g.food.x, 13);
  assert.equal(step(g, 'r'), 'eat');
  assert.equal(g.bonus, null);
  assert.equal(g.food.x, 14);
  assert.equal(step(g, 'r'), 'won');
  assert.equal(g.bccHits, 0);
});
