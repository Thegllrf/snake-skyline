const test = require('node:test');
const assert = require('node:assert/strict');
const SnakeGame = require('../docs/engine.js');
const fs = require('node:fs');
const vm = require('node:vm');
test('browser export and centered opening on both layouts', () => {
  const context = {window:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../docs/engine.js'), 'utf8'), context);
  assert.equal(typeof context.window.SnakeGame, 'function');
  for (const [w,h] of [[24,14],[15,17]]) {
    const g = new SnakeGame(w,h);
    assert.equal(g.state, 'ready');
    assert.equal(g.step(), null);
    assert.equal(g.turn('up'), false);
    assert.equal(g.snake.length, 5);
    assert.deepEqual(g.food, {x:g.snake[0].x+4, y:g.snake[0].y, kind:'LV'});
    g.start();
    assert.deepEqual([g.step(),g.step(),g.step(),g.step()],['move','move','move','eat']);
    assert.equal(g.score, 1);
    assert.equal(g.food.kind, 'Chanel');
    assert.equal(g.snake.length, 6);
  }
});
test('queued turns, invalid directions, reversals, pause, resume and reset', () => {
  const g = new SnakeGame(24,14);
  g.start();
  for (const bad of ['left','right','__proto__','no',undefined]) assert(!g.turn(bad));
  assert(g.turn('up'));
  assert(!g.turn('down'));
  assert(g.turn('left'));
  assert(!g.turn('down'));
  g.step();
  assert.equal(g.dir,'up');
  g.pause();
  const snapshot = JSON.stringify(g);
  assert(!g.turn('right'));
  assert.equal(g.step(),null);
  assert.equal(JSON.stringify(g),snapshot);
  g.resume();
  assert.equal(g.step(),'move');
  assert.equal(g.dir,'left');
  g.reset();
  assert.deepEqual(g,new SnakeGame(24,14));
});
test('wall, self and vacating tail', () => {
  const g = new SnakeGame(24,14);
  g.start();
  g.turn('up');
  for(let i=0;i<7;i++) assert.equal(g.step(),'move');
  assert.equal(g.step(),'over');
  assert.equal(g.state,'over');
  assert.equal(g.step(),null);
  g.reset();g.start();
  g.turn('up');g.step();g.turn('left');g.step();g.turn('down');
  assert.equal(g.step(),'over');
  g.reset();g.start();
  g.snake=[{x:5,y:4},{x:4,y:4},{x:4,y:5},{x:5,y:5}];
  g.turn('down');
  assert.equal(g.step(),'move');
  assert.deepEqual(g.snake[0], {x:5,y:5});
});
test('two diploma thresholds, safe placement, persistent cap', () => {
  const g = new SnakeGame(64,14);
  g.start();
  for(let n=1;n<=21;n++) {
    assert.equal(g.food.kind==='diploma', n%10===0);
    assert(!g.snake.some(p=>p.x===g.food.x&&p.y===g.food.y));
    Object.assign(g.food,{x:g.snake[0].x+1,y:g.snake[0].y});
    assert.equal(g.step(), n%10===0?'graduate':'eat');
    assert.equal(g.score,n);
    assert.equal(g.graduated,n>=10);
  }
  g.reset();assert(!g.graduated);
});
test('last available square and winning',()=>{
  const g = new SnakeGame(9,1);
  g.start();
  g.snake = Array.from({length:7},(_,i)=>({x:6-i,y:0}));
  g.food.x=7;
  assert.equal(g.step(),'eat');
  assert.equal(g.food.x,8);
  assert.equal(g.step(),'won');
  assert.equal(g.state,'won');
  assert.equal(g.food,null);
  assert.equal(g.step(),null);
});

test('seeded placements are deterministic and reset rewinds the game', () => {
  const g = new SnakeGame(24, 14, 0);
  const opening = game => {
    game.start();
    for (let i = 0; i < 4; i++) game.step();
    return game.food;
  };
  const first = opening(g);
  assert.deepEqual(first, opening(new SnakeGame(24, 14, 0)));
  assert.notDeepEqual(first, opening(new SnakeGame(24, 14, 1)));
  g.reset();
  assert.equal(g.seed, 0);
  assert.equal(g.moves, '');
  assert.deepEqual(opening(g), first);
  const random = new SnakeGame(24, 14);
  assert.deepEqual(opening(random), opening(new SnakeGame(24, 14, random.seed)));
  assert.throws(() => new SnakeGame(24, 14, -1), RangeError);
});

test('trace captures applied direction, not ignored or paused input, through the fatal step', () => {
  const g = new SnakeGame(24, 14, 42);
  g.start();
  g.turn('left');
  g.turn('up');
  g.turn('left');
  g.step();
  g.pause();
  g.step();
  assert.equal(g.moves, 'u');
  g.resume();
  g.step();
  g.turn('down');
  assert.equal(g.step(), 'over');
  assert.equal(g.step(), null);
  assert.equal(g.moves, 'uld');
  assert(SnakeGame.verify(g));
});

test('replay validates both boards, boundary seeds and exact terminal score', () => {
  for (const [cols, rows] of [[24,14], [15,17]]) {
    for (const seed of [0, 42, 0xffffffff]) {
      const g = new SnakeGame(cols, rows, seed);
      g.start();
      for (let i = 0; i < cols && g.state === 'playing'; i++) g.step();
      const data = {cols, rows, seed:g.seed, moves:g.moves, score:g.score};
      assert(data.score >= 1);
      assert(SnakeGame.verify(data));
      assert(!SnakeGame.verify({...data, score:data.score + 1}));
      assert(!SnakeGame.verify({...data, score:data.score - 1}));
      assert(!SnakeGame.verify({...data, moves:data.moves.slice(0,-1)}));
      assert(!SnakeGame.verify({...data, moves:data.moves + 'r'}));
    }
  }
});

test('rejects malformed, oversized, reversed and unfinished submissions', () => {
  const good = {cols:24, rows:14, seed:42, moves:'uld', score:0};
  assert(SnakeGame.verify(good));
  for (const bad of [null, undefined, false, 0, [], {}, 'uld']) assert(!SnakeGame.verify(bad));
  for (const patch of [
    {cols:'24'}, {rows:17}, {rows:14.5}, {cols:1e8}, {score:-1}, {score:331.1},
    {score:'0'}, {score:NaN}, {score:null}, {score:Infinity}, {seed:'42'},
    {seed:42.5}, {seed:-1}, {seed:null}, {seed:undefined}, {seed:0x100000000},
    {moves:['u','l','d']}, {moves:'l'}, {moves:'luld'}, {moves:'uD'}, {moves:'u'},
    {moves:'uldr'}, {moves:'uld\n'}, {moves:'u'.repeat(30001)}, {moves:''}
  ]) assert(!SnakeGame.verify({...good,...patch}),JSON.stringify(patch).slice(0,70));
});

for (const [cols, rows, x, y] of [[24, 14, 11, 7], [15, 17, 7, 8]]) {
  test(`trace on ${cols}×${rows} excludes wall and self collisions`, () => {
    const g = new SnakeGame(cols, rows, 42);
    assert.deepEqual(g.trace(), [{x, y}]);
    g.start();
    g.turn('up');
    for (let i = 0; i < y; i++) assert.equal(g.step(), 'move');
    assert.equal(g.step(), 'over');
    assert.deepEqual(g.trace(), Array.from({length: y + 1}, (_, i) => ({x, y: y - i})));
    assert.equal(g.moves.length, y + 1);
    assert(SnakeGame.verify(g));
    g.reset();
    assert.deepEqual(g.trace(), [{x, y}]);
    g.start();
    for (const dir of ['up', 'left', 'down']) {
      g.turn(dir);
      g.step();
    }
    assert.equal(g.state, 'over');
    assert.deepEqual(g.trace(), [{x, y}, {x, y: y - 1}, {x: x - 1, y: y - 1}]);
    assert.equal(g.moves, 'uld');
    assert(SnakeGame.verify(g));
  });

  test(`trace on ${cols}×${rows} preserves repeated walks without changing the game`, () => {
    const g = new SnakeGame(cols, rows, 42);
    const observed = [{x, y}];
    g.start();
    for (let lap = 0; lap < 2; lap++) {
      for (const dir of ['right', 'down', 'left', 'up']) {
        g.turn(dir);
        for (let n = 0; n < 2; n++) {
          assert.equal(g.step(), 'move');
          observed.push({...g.snake[0]});
        }
      }
    }
    const snapshot = JSON.stringify(g);
    const points = g.trace();
    assert.deepEqual(points, observed);
    assert.deepEqual(points.slice(1, 9), points.slice(9));
    points[0].x = -1;
    g.pause();
    assert.deepEqual(g.trace(), observed);
    g.resume();
    assert.equal(JSON.stringify(g), snapshot);
  });
}

test('trace includes the final winning pickup', () => {
  const g = new SnakeGame(9, 1, 42);
  g.start();
  for (let x = 5; x <= 8; x++) {
    g.food.x = x;
    assert.equal(g.step(), x === 8 ? 'won' : 'eat');
  }
  assert.equal(g.state, 'won');
  assert.deepEqual(g.trace(), [4, 5, 6, 7, 8].map(x => ({x, y: 0})));
});

test('verifiedGame returns only a completed, valid replay', () => {
  const data = {cols:24, rows:14, seed:42, moves:'uld', score:0};
  const game = SnakeGame.verifiedGame(data);
  assert(game instanceof SnakeGame);
  assert.equal(game.state, 'over');
  assert.equal(game.seed, 42);
  assert.equal(SnakeGame.verify(data), true);
  assert.deepEqual(game.drawing(), {
    first:{x:11,y:7}, last:{x:10,y:6}, steps:2, edges:[[10,6,11,6],[11,6,11,7]]
  });
  for (const bad of [null, {}, {...data, seed:-1}, {...data,moves:'ul'}, {...data,moves:'uldr'},
    {...data,moves:'luld'}, {...data,score:1}, {...data,moves:'r'.repeat(30001)}]) {
    assert.equal(SnakeGame.verifiedGame(bad), null);
    assert.equal(SnakeGame.verify(bad), false);
  }
});

test('drawing collapses reversed segments, sorts by numeric coordinates and preserves step count', () => {
  const g = new SnakeGame(15, 17, 12);
  const origin = {x:7,y:8};
  assert.deepEqual(g.drawing(), {first:origin,last:origin,steps:0,edges:[]});
  g.start();
  for (const dir of ['right','right','down','down','right','up','up','left','left','left']) {
    g.turn(dir);
    assert.equal(g.step(),'move');
  }
  const drawing = {
    first:origin, last:origin, steps:10,
    edges:[[7,8,8,8],[8,8,9,8],[9,8,9,9],[9,8,10,8],[9,9,9,10],[9,10,10,10],
           [10,8,10,9],[10,9,10,10]]
  };
  const before = JSON.stringify(g);
  assert.deepEqual(g.drawing(), drawing);
  assert.equal(JSON.stringify(g), before);
  g.drawing().edges[0][0] = -1;
  assert.deepEqual(g.drawing(), drawing);
});

test('drawing contains no seed or path order and retains the final winning edge', () => {
  function loop(seed, dirs) {
    const g = new SnakeGame(24,14,seed);
    g.start();
    for (const dir of dirs) {
      g.turn(dir);
      g.step();
      g.step();
    }
    return g.drawing();
  }
  const a = loop(0, ['right','down','left','up']);
  const b = loop(42, ['down','right','up','left']);
  assert.deepEqual(a,b);
  assert.deepEqual(Object.keys(a).sort(), ['edges','first','last','steps']);
  const g = new SnakeGame(9,1,42);
  g.start();
  for (let x=5;x<=8;x++) {
    g.food.x = x;
    g.step();
  }
  assert.equal(g.state,'won');
  assert.deepEqual(g.drawing(),{first:{x:4,y:0},last:{x:8,y:0},steps:4,
    edges:[[4,0,5,0],[5,0,6,0],[6,0,7,0],[7,0,8,0]]});
});

test('rules 1, unversioned and rules 2 replays reproduce their own pickups', () => {
  assert.throws(() => new SnakeGame(24, 14, 42, 0), RangeError);
  for (const [cols, rows, rightSteps] of [[24, 14, 13], [15, 17, 8]]) {
    const moves = 'uurrddlluuuuu' + 'r'.repeat(rightSteps);
    const legacy = {cols, rows, seed:42, moves, score:0};
    const current = {...legacy, rules:2, score:5};
    const before = SnakeGame.verifiedGame(legacy);
    assert.equal(before.rules, 1);
    assert.equal(before.bonusCount, 0);
    assert.equal(before.bonus, null);
    assert(SnakeGame.verify({...legacy, rules:1}));
    const after = SnakeGame.verifiedGame(current);
    assert.equal(after.rules, 2);
    assert.equal(after.bonusCount, 1);
    assert.equal(after.snake.length, 6);
    assert.deepEqual(after.drawing(), before.drawing());
    assert.equal(after.score - 5 * after.bonusCount, 0);
    assert(SnakeGame.verify({...current, bonusCount:1}));
    for (const rules of [0, 1, 4, '2', null]) assert(!SnakeGame.verify({...current, rules}));
    assert.equal(SnakeGame.verify({...current, rules:3}),cols===15);
    assert(!SnakeGame.verify({...current, bonusCount:2}));
    assert(!SnakeGame.verify({...current, score:0}));
  }
  const old = new SnakeGame(24, 14, 42, 1);
  old.start();
  for (let i = 0; i < 8; i++) old.step();
  assert.equal(old.bonus, null);
  assert.deepEqual(old.food, {x:12, y:8, kind:'Chanel'});
});

test('bonus spawns at step eight, pauses, walks, expires and respawns deterministically', () => {
  const g = new SnakeGame(24, 14, 42);
  const lap = ['up','up','right','right','down','down','left','left'];
  const playTo = n => {
    while (g.moves.length < n) {
      const prev = g.bonus && {...g.bonus};
      g.turn(lap[g.moves.length % lap.length]);
      assert.equal(g.step(), 'move');
      const b = g.bonus;
      if (!b) continue;
      assert(b.x >= 0 && b.x < g.cols && b.y >= 0 && b.y < g.rows);
      assert(b.facing === 1 || b.facing === -1);
      assert(![g.food, ...g.snake].some(p => p.x === b.x && p.y === b.y));
      if (prev) assert(Math.abs(b.x - prev.x) + Math.abs(b.y - prev.y) <= 1);
    }
  };
  assert.equal(g.rules, 2);
  g.start();
  playTo(7);
  assert.equal(g.bonus, null);
  playTo(8);
  const first = {...g.bonus};
  assert.equal(first.remaining, 10000);
  g.pause();
  for (let i = 0; i < 60; i++) assert.equal(g.step(), null);
  assert.deepEqual(g.bonus, first);
  g.resume();
  playTo(12);
  assert.deepEqual(g.bonus, {...first, remaining:9240});
  playTo(13);
  assert.equal(g.bonus.x, first.x + first.facing);
  playTo(60);
  assert.equal(g.bonus.remaining, 120);
  playTo(61);
  assert.equal(g.bonus, null);
  playTo(150);
  assert.equal(g.bonus, null);
  playTo(151);
  assert.equal(g.bonus.remaining, 10000);
  g.reset();
  assert.equal(g.bonus, null);
  assert.equal(g.bonusCount, 0);
  g.start();
  playTo(8);
  assert.deepEqual(g.bonus, first);
});

test('bonus counts once before moving, updates the existing food and crosses milestones', () => {
  for (const ordinary of [4,5,8,9,10,14,19]) {
    const g = new SnakeGame(80, 14, 42);
    g.start();
    for (let i = 0; i < ordinary; i++) {
      Object.assign(g.food, {x:g.snake[0].x + 1, y:g.snake[0].y});
      assert.equal(g.step(), i % 10 === 9 ? 'graduate' : 'eat');
    }
    const food = {...g.food};
    const length = g.snake.length;
    g.bonus = {x:g.snake[0].x + 1, y:g.snake[0].y, remaining:1, facing:1};
    assert.equal(g.step(), 'bonus');
    assert.equal(g.snake.length, length + 1);
    assert.equal(g.bonus, null);
    assert.equal(g.score, ordinary + 5);
    assert.equal(g.bonusCount, 1);
    assert.equal(g.graduated, ordinary >= 5);
    assert.equal(g.food.x, food.x);
    assert.equal(g.food.y, food.y);
    assert.equal(g.food.kind === 'diploma', ordinary % 10 === 4);
    if (ordinary % 10 === 9) assert.equal(food.kind, 'diploma');
    Object.assign(g.food, {x:g.snake[0].x + 1, y:g.snake[0].y});
    assert.equal(g.step(), ordinary % 10 === 4 ? 'graduate' : 'eat');
    assert.equal(g.score - 5 * g.bonusCount, ordinary + 1);
    assert.equal(g.bonus, null);
    g.reset();
    assert.equal(g.bonusCount, 0);
  }
});

test('bonus and regular pickup never compete for the final cell', () => {
  const g = new SnakeGame(9, 1, 42);
  g.start();
  g.bonus = {x:8, y:0, remaining:10000, facing:-1};
  for (let x = 5; x <= 7; x++) {
    g.food.x = x;
    assert.equal(g.step(), 'eat');
    if (x < 7) assert.notEqual(g.food.x, g.bonus.x);
  }
  assert.equal(g.bonus, null);
  assert.equal(g.food.x, 8);
  assert.equal(g.step(), 'won');
  assert.equal(g.bonusCount, 0);
});
