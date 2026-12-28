const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {readFileSync}=require('node:fs');
const Game=require('../docs/engine.js');
async function setup(t){
  const {studio}=await import('../leaderboard/studio.mjs');
  const {scores}=await import('../leaderboard/scores.mjs');
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const schema of ['schema','add-works','add-studio'])db.exec(readFileSync(require.resolve('../leaderboard/'+schema+'.sql'),'utf8'));
  const d1={prepare(sql){
    const s=db.prepare(sql);
    const bound=(...args)=>({first:()=>s.get(...args),run:()=>s.run(...args),all:()=>s.columns().length?{results:s.all(...args)}:{meta:s.run(...args)}});
    return {...bound(),bind:bound};
  },batch:arr=>arr.map(q=>q.all())};
  return async (action,fields={},status=200,person='a')=>{
    const fn=['badge','submit','me','remove'].includes(action)?scores:studio;
    const req=new Request('https://game.test/api/studio',{method:'POST',body:JSON.stringify({action,key:person.repeat(64),...fields})});
    const res=await fn(req,d1,Game),body=await res.json();
    assert.equal(res.status,status,JSON.stringify(body));
    return body;
  };
}
function run(seed,rules=2){
  const g=new Game(15,17,seed,rules);g.start();
  while(g.state==='playing')g.step();
  const {moves,score,cols,rows}=g;
  return {seed,moves,score,cols,rows,rules};
}
test('daily rollover, shared replay, theme bonus, PB, withdrawal and rejects wrong day/seed/score',async t=>{
  const api=await setup(t);
  const {brief}=await api('today'),{day,seed,metric}=brief;
  assert.equal(brief.rules,3);
  const game=run(seed,brief.rules);
  const payload={day,name:'评委',game};
  const r=await api('enter',payload);
  assert.equal(r.mine.points,game.score+Game.verifiedGame(game).designBonus(metric));
  assert.equal(r.mine.rank,1);
  const renamed=await api('enter',{...payload,name:'新署名'});
  assert.equal(renamed.mine.name,'新署名');
  assert.equal(renamed.mine.points,r.mine.points);
  const tie=await api('enter',payload,200,'b');
  assert.equal(tie.mine.rank,1);
  assert.equal(tie.rows.length,2);
  assert.equal(JSON.stringify(tie.rows).includes('moves'),false);
  await api('enter',{...payload,day:'2010-01-02'},409);
  await api('enter',{...payload,game:run((seed^1)>>>0,brief.rules)},422);
  await api('enter',{...payload,game:{...game,score:333}},422);
  assert.equal((await api('withdraw')).rows.length,1);
  assert.equal((await api('today')).mine,null);
});
test('daily chase replays are authoritative and isolated from global scores, ghosts and old tabs',async t=>{
  const api=await setup(t);
  const original=Date.now;
  t.after(()=>{Date.now=original;});
  Date.now=()=>Date.parse('2024-01-02T00:00:00Z');
  const {brief}=await api('today');
  const game={cols:15,rows:17,rules:brief.rules,seed:brief.seed,moves:'rrrrrdddruuuuulddddddddluurrrr',score:3,bonusCount:0};
  const replay=Game.verifiedGame(game);
  assert.equal(replay.bccHits,1);
  const payload={day:brief.day,name:'蛇同学',game};
  const {mine}=await api('enter',payload);
  assert.equal(mine.points,3+replay.designBonus(brief.metric));
  await api('enter',{...payload,game:{...game,rules:2}},409);
  await api('enter',{...payload,game:{...game,score:8}},422);
  await api('enter',{...payload,game:{...game,rules:1}},422);
  await api('enter',{...payload,game:run(brief.seed,2)},200,'b');
  await api('submit',payload,422);
  await api('publishGhost',payload,422);
  Date.now=()=>Date.parse('2024-01-02T16:00:00Z');
  const next=await api('today');
  assert.deepEqual(next.winner.drawing,replay.drawing());
  await api('enter',payload,409);
});
test('all seven themes use the same calculation for HUD and completed replay',()=>{
  const topics=Array.from({length:7},(_,i)=>Game.brief('2024-01-0'+(i+1)));
  assert.equal(new Set(topics.map(t=>t.metric)).size,7);
  const g=new Game(15,17,42);g.start();
  for(const ch of 'rrrruuuulllldddd'.repeat(6)){
    if(g.state!=='playing')break;
    g.turn({u:'up',r:'right',l:'left',d:'down'}[ch]);g.step();
    g.designBonus('reuse');
  }
  while(g.state==='playing')g.step();
  const replay=Game.verifiedGame({cols:g.cols,rows:g.rows,rules:g.rules,moves:g.moves,score:g.score,seed:g.seed});
  for(const {metric} of topics)assert.equal(replay.designBonus(metric),g.designBonus(metric));
  assert(g.designBonus('turns')>0);assert(g.designBonus('reuse')>=2);
  g.reset();assert.equal(g.designBonus('reuse'),0);
});
const corner='u'.repeat(8)+'l'.repeat(7),lap='ddrruull';
function draw(g,moves){
  for(const ch of moves){
    const dir={u:'up',r:'right',l:'left',d:'down'}[ch];
    if(g.dir!==dir)assert(g.turn(dir));
    assert(g.step());
    g.designBonus('edge');
  }
}
test('the three loop topics count a location only once per pickup, without changing past drawings',()=>{
  const topics=Array.from({length:7},(_,i)=>Game.brief('2024-01-0'+(i+1),true));
  assert.deepEqual(topics.filter(t=>t.segmented).map(t=>t.metric),['reuse','edge','turns']);
  for(const [day,n,legacy,now] of [
    ['2026-12-29',50,86,3],['2026-12-30',30,40,1],['2026-12-28',50,98,2]
  ]){
    const {metric,seed}=Game.brief(day,true);
    const g=new Game(15,17,seed,3,true);g.start();
    draw(g,corner+lap.repeat(2));
    assert.equal(g.designBonus(metric),now);
    draw(g,lap.repeat(n-2)+'l');
    assert.equal(g.designBonus(metric),now);
    // A +5 bonus lies along the reuse loop. It must not reopen those tiles.
    assert.equal(g.score,metric==='reuse'?5:0);
    const record={cols:15,rows:17,rules:3,seed,moves:g.moves,score:g.score};
    const original=Game.verifiedGame(record);
    assert.equal(original.designBonus(metric),legacy);
    assert.deepEqual(original.drawing(),g.drawing());
    assert.equal(Game.verifiedGame({...record,segmented:true}).designBonus(metric),now);
  }
});
test('a regular pickup reopens visited locations and carries partial progress in HUD and replay',()=>{
  const {seed}=Game.brief('2026-12-29');
  const g=new Game(15,17,seed,3,true);g.start();
  const totals=()=>['edge','turns','reuse'].map(m=>g.designBonus(m));
  draw(g,corner+lap.repeat(3));
  assert.deepEqual(totals(),[3,1,2]);
  draw(g,'d'.repeat(8)+'r'.repeat(11)); // first pickup, at (11, 8)
  assert.equal(g.score,1);
  assert.deepEqual(totals(),[5,2,2]);
  draw(g,'u'.repeat(8)+'l'.repeat(11)+lap);
  assert.deepEqual(totals(),[10,4,5]);
  draw(g,lap.repeat(2)+'l');
  assert.deepEqual(totals(),[10,4,5]);
  const replay=Game.verifiedGame(g);
  for(const m of ['reuse','edge','turns','bonus','gifts','height','line']){
    assert.equal(replay.designBonus(m),g.designBonus(m));
  }
  g.reset();
  assert.deepEqual(totals(),[0,0,0]);
});
test('server selects the scoring policy at Beijing midnight regardless of client flags',async t=>{
  const api=await setup(t);
  let now=Date.parse('2026-12-28T15:59:59Z');
  t.mock.method(Date,'now',()=>now);
  const submit=async (expected,points,bonusCount)=>{
    const {brief}=await api('today');
    assert.equal(brief.segmented,expected);
    assert.equal(brief.rule.includes('吃普通道具'),expected);
    const game={cols:15,rows:17,seed:brief.seed,moves:corner+lap.repeat(50)+'l',score:5*bonusCount,
      bonusCount,rules:3,segmented:!expected};
    const result=await api('enter',{day:brief.day,name:'评委',game});
    assert.equal(result.mine.points,points);
    return result;
  };
  await submit(false,103,1);
  now+=1000;
  const next=await submit(true,3,0);
  assert.equal(next.winner.points,103);
  assert.equal(next.winner.brief.segmented,false);
});
test('score opt-in and badge are independent; ghost tied to exact best run and owner',async t=>{
  const api=await setup(t);
  const game=run(9);
  const pub=await api('submit',{game,name:'张三',publishDrawing:true});
  assert.equal((await api('ghosts')).rows.length,0);
  const body=await api('badge',{badge:'前首席改稿师'});
  assert.equal(body.mine.work,pub.mine.work);
  assert.equal(body.rows[0].badge,'前首席改稿师');
  await api('badge',{badge:'虚假称号'},400);
  await api('publishGhost',{game},409,'b');
  await api('publishGhost',{game:run(8)},409);
  await api('publishGhost',{game});
  const work=body.mine.work;
  assert.deepEqual((await api('ghost',{work},200,'b')).game,game);
  await api('ghost',{work},404);
  await api('hideGhost');await api('ghost',{work},404,'b');
  assert.equal((await api('badge',{badge:''})).mine.badge,'');
  await api('publishGhost',{game});await api('remove');
  assert.equal((await api('ghosts')).rows.length,0);
});
test('four seats, full and spectator boundaries, all-ready start, replay-safe votes',async t=>{
  const api=await setup(t);
  const {code}=await api('club',{op:'create',mode:'four',name:'房主'});
  await api('club',{op:'poll',code},403,'b');
  for(const who of 'bcd')await api('club',{op:'join',code,name:who},200,who);
  await api('club',{op:'join',code,name:'五'},409,'e');
  for(const who of 'abcd'){
    const r=await api('club',{code,op:'vote',ready:true,round:0},200,who);
    assert.equal(!!r.game,who==='d');
    assert(!JSON.stringify(r).includes('a'.repeat(64)));
  }
  await api('club',{code,op:'vote',ready:true,round:0},409);
});
test('joint controls, timed reversal and server-controlled collisions',async()=>{
  const {turn,advance,begin}=await import('../leaderboard/club.mjs');
  const g=begin('team',0);
  assert(!turn(g,1,'u'));assert(turn(g,0,'u'));assert(turn(g,1,'r'));
  advance(g,3600);assert.equal(g.snakes[0].body[0],8*19+5);
  const duel=begin('invert',0);advance(duel,4500);
  assert.equal(duel.snakes[0].flip,15);
  turn(duel,1,'d');advance(duel,4800);assert.equal(duel.snakes[1].dir,'u');
  advance(duel,90000);assert(duel.ended);
});
