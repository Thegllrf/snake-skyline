const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const SnakeGame=require('../docs/engine.js');

function setup(){
  const nodes={},awards=[];
  let rival;
  const el=id=>nodes[id]??={classList:{remove(){},toggle(){}}};
  const w={SnakeGame,clearTimeout,document:{getElementById:el},Academy:{bounty:g=>awards.push(g)},
    paintOpponent:(_,g)=>rival=g};
  w.window=w;
  vm.runInNewContext(fs.readFileSync(require.resolve('../docs/duel.js'),'utf8'),w);
  const duel=w.makeDuel({read:()=>'a'.repeat(64),begin(){},unlock(){}});
  return {duel,el,awards,draw(){duel.draw(0);return rival;}};
}

test('ghost starts both players on the shared seed, replays one turn per tick and awards a win only once',()=>{
  const {duel,el,awards,draw}=setup();
  const entry={name:'设计师',game:{cols:15,rows:17,seed:86,rules:2,moves:'u'.repeat(9),score:0}};
  assert.equal(duel.ghost({...entry,game:{...entry.game,score:100}}),false);
  const local=duel.ghost(entry);
  assert.equal(local.bounty.name,entry.name);
  assert.equal(duel.online,false);
  assert.equal(duel.active,true);
  assert.equal(draw().seed,local.seed);
  assert.equal(local.cols,15);
  while(local.state==='playing'){
    local.step();duel.tick();
    assert.equal(draw().moves.length,local.moves.length);
  }
  duel.finish();duel.finish();duel.summary();
  assert.equal(draw().moves,entry.game.moves);
  assert.equal(awards.length,1);
  assert.equal(awards[0],local);
  assert.match(el('matchResult').textContent,/你赢了/);
});

test('the ghost final score counts even if its path is longer than the challenger round',()=>{
  const {duel,awards,draw,el}=setup();
  const entry={name:'榜上蛇',game:{cols:15,rows:17,seed:0,rules:2,
    moves:'rrrruuuulllldddd'.repeat(11)+'rrrrrrrr',score:6}};
  const local=duel.ghost(entry);
  while(local.state==='playing'){local.step();duel.tick();}
  assert(draw().moves.length<entry.game.moves.length);
  duel.finish();duel.summary();
  assert.equal(draw().score,6);
  assert.match(el('matchResult').textContent,/惜败.*6 榜上蛇/);
  assert.equal(awards.length,0);
  duel.clear();
  assert.equal(duel.active,false);
});
