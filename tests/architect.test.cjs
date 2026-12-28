const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const SnakeGame = require('../docs/engine.js');

const context = {window: {}, atob};
vm.runInNewContext(fs.readFileSync(require.resolve('../docs/architect.js'), 'utf8'), context);
const {Architect} = context.window;

for (const [cols, rows] of [[24, 14], [15, 17]]) {
  test(`architect plays deterministically on ${cols}×${rows} without mutating the game`, () => {
    assert.ok(Number.isInteger(Architect.episodes) && Architect.episodes > 0);
    const game = new SnakeGame(cols, rows, 42);
    game.start();
    for (let i = 0; i < 128 && game.state === 'playing'; i++) {
      const before = JSON.stringify(game);
      const dir = Architect.turn(game);
      assert.equal(Architect.turn(game), dir);
      assert.equal(JSON.stringify(game), before);
      if (dir !== game.dir) assert.equal(game.turn(dir), true);
      game.step();
    }
    assert.ok(game.score >= 1);
  });
}
