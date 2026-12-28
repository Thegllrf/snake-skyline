const test = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../docs/engine.js');
const {swipe, turn, preview} = require('../docs/controls.js');

function play() {
  const g = new Game(15,17,20);
  g.start();
  return g;
}

test('one diagonal with alternating pixel jitter produces one legal turn even across a tick', () => {
  for (const [sx,sy] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
    const g = play(), finger = {x:175,y:325,canPause:true}, accepted = [];
    for (let n=1;n<=6;n++) {
      const dir = swipe(finger,175+sx*(10*n+n%2),325+sy*10*n,g);
      if (dir) accepted.push(turn(g,dir));
      if (n===2) g.step();
    }
    assert.deepEqual(accepted,[sy===1?'down':'up']);
    assert.equal(finger.canPause,false);
    assert.deepEqual(g.queue,[]);
  }
});

test('an intentional L still queues two turns immediately, with a fresh axis on the next swipe', () => {
  const g=play(), finger={x:155,y:310,canPause:true};
  assert.equal(swipe(finger,155,318,g),null);
  assert(finger.canPause);
  assert.equal(turn(g,swipe(finger,155,319,g)),'down');
  assert.equal(turn(g,swipe(finger,180,320,g)),'right');
  assert.deepEqual(g.queue,['down','right']);
  g.step();g.step();
  assert.equal(g.moves,'dr');
  assert.equal(turn(g,swipe({x:180,y:320},180,300,g)),'up');
});

function spin() {
  const g = play();
  g.revision=0;
  for (const key of 'rrrdddddlll') {
    const dir = {r:'right',d:'down',l:'left'}[key];
    if (g.dir!==dir) assert(turn(g,dir));
    g.step();
  }
  turn(g,'up');
  turn(g,'left');
  assert.equal(preview(g),'↑');
  g.step();
  g.revision++;
  assert.equal(g.moves.length,12);
  assert.equal(preview(g),'↑');
  return g;
}

test('the screen arrow follows the board and the carry can be corrected or canceled before step 13', () => {
  for (const [choice,target,hint] of [
    [null,'left','↑'],['up','left','↑'],['left','left','↑'],['down','right','↓'],['right','up','→']
  ]) {
    const g=spin();
    if (choice) turn(g,choice,true);
    assert.equal(preview(g),hint);
    g.step();
    assert.equal(g.dir,target);
    assert.equal(g.moves[12],target[0]);
    assert.equal(g.queue.length,0);
  }
});

test('screen-space diagonal and buffered turns use the final orientation after every quarter turn', () => {
  for (let revision=0;revision<8;revision++) {
    const g=play();
    g.revision=revision;
    const dir=swipe({x:0,y:0},11,10,g);
    assert.equal(dir,revision%2?'right':'down');
    assert(turn(g,dir));
    assert(turn(g,revision%2?'down':'right'));
    assert.equal(preview(g),revision%2?'→':'↓');
    g.step();
    assert.equal(preview(g),revision%2?'↓':'→');
  }
});
