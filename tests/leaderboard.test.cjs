const test = require('node:test');
const assert = require('node:assert/strict');
const {DatabaseSync} = require('node:sqlite');
const {readFileSync} = require('node:fs');
const Game = require('../docs/engine.js');

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(readFileSync(require.resolve('../leaderboard/schema.sql'),'utf8'));
  db.exec(readFileSync(require.resolve('../leaderboard/add-works.sql'),'utf8'));
  db.exec(readFileSync(require.resolve('../leaderboard/add-rooms.sql'),'utf8'));
  db.exec(readFileSync(require.resolve('../leaderboard/add-studio.sql'),'utf8'));
  const binding = {
    prepare(sql) {
      const stmt=db.prepare(sql);
      const bound=(...args)=>()=>/^SELECT/.test(sql)
        ? {results:stmt.all(...args)} : {meta:stmt.run(...args)};
      return Object.assign(bound(), {bind:bound});
    },
    batch(stmts) { return stmts.map(s=>s()); }
  };
  const call = async (body,status=200,origin='https://thegllrf.github.io',work=null)=>{
    const {scores}=await import('../leaderboard/scores.mjs');
    const req=new Request('https://example.com/api/scores'+(work?'?work='+work:''),{method:body?'POST':'GET',
      headers:{origin},body:JSON.stringify(body)});
    const response=await scores(req,binding,Game);
    assert.equal(response.status,status);
    return response.json();
  };
  return Object.assign(call,{db});
}
function entry(n,score=1) {
  // Use a seed whose straight opening picks up exactly the requested count.
  for (let seed=n*1000;seed<(n+1)*1000;seed++) {
    const g=new Game(24,14,seed);
    g.start();
    while(g.state==='playing')g.step();
    if(g.score===score)return {action:'submit',key:n.toString(16).padStart(64,'0'),
      name:'小蛇'+n,game:{cols:g.cols,rows:g.rows,seed,moves:g.moves,score}};
  }
  throw Error('No matching seed');
}
test('personal best, ties, privacy and withdrawal',async t=>{
  const call=setup(t),first=entry(1),second=entry(2);
  assert.equal((await call()).total,0);
  assert((await call(first)).saved);
  assert(!(await call(first)).saved);
  assert.equal((await call(second)).mine.rank,1);
  assert.equal((await call(entry(3,2))).mine.rank,1);
  const board=await call();
  assert.deepEqual(board.rows.map(r=>r.rank),[1,2,2]);
  assert.equal(board.mine,null);
  assert(board.rows.every(r=>!r.me&&!r.key&&!r.player&&!r.run&&!r.runId&&!r.moves));
  const personal=await call({action:'me',key:first.key});
  assert.equal(personal.mine.runId,call.db.prepare("SELECT run FROM scores WHERE name=?").get(first.name).run);
  assert.ok(personal.rows.every(r=>!r.runId));
  assert.equal((await call(entry(3))).mine.score,2);
  assert.equal((await call({action:'remove',key:first.key})).total,2);
  assert.equal((await call({action:'me',key:first.key})).mine,null);
  assert.equal((await call({action:'me',key:second.key})).mine.name,second.name);
});
test('invalid names, scores, origins, duplicates and oversized bodies rejected',async t=>{
  const call=setup(t),r=entry(4);
  await call({...r,name:'<img>'},400);
  await call({...r,key:'1'},400);
  await call({...r,game:{...r.game,score:99}},422);
  await call({...r,name:'a'.repeat(40000)},400);
  await call(r,403,'https://example.org');
  assert.equal((await call()).total,0);
  await call(r);
  await call({...r,key:entry(5).key},409);
  assert.equal((await call()).total,1);
});
test('a player outside the visible top 50 can see their rank',async t=>{
  const call=setup(t);
  for(let i=1;i<=50;i++) await call(entry(i,2));
  const board=await call(entry(51));
  assert.equal(board.mine.rank,51);
  assert.equal(board.total,51);
  assert.equal(board.rows.length,50);
});
test('public artwork belongs to the verified best run, never to the nickname',async t=>{
  const call=setup(t),one=entry(10),two=entry(12);
  const work = (id,code=200)=>call(undefined,code,undefined,id);
  const old=await call(one);
  assert.equal(old.rows[0].work,null);
  const submitted=await call({...one,publishDrawing:true,drawing:{steps:300}});
  const id=submitted.rows[0].work;
  assert(id && id===submitted.mine.work);
  const publicArt=await work(id);
  assert.deepEqual(publicArt.drawing,Game.verifiedGame(one.game).drawing());
  assert.deepEqual(Object.keys(publicArt).sort(),['date','drawing','name','rank','score']);
  const other=await call({...two,name:one.name,publishDrawing:true});
  assert.notEqual(other.mine.work,id);
  assert.equal((await work(other.mine.work)).name,one.name);
  const tied=await call({...entry(11),key:one.key,publishDrawing:true});
  assert.equal(tied.mine.work,id);
  const best=await call({...entry(10,2),publishDrawing:true});
  assert.notEqual(best.mine.work,id);
  await work(id,404);
  assert.equal((await work(other.mine.work)).rank,2);
  const lower=await call({...one,publishDrawing:true});
  assert.equal(lower.mine.work,best.mine.work);
  assert.equal((await work(best.mine.work)).score,2);
  await call({action:'remove',key:one.key});
  await work(best.mine.work,404);
  assert.equal((await work(other.mine.work)).rank,1);
});
test('bonus points and the count displayed on the print come from server replay',async t=>{
  const call=setup(t);
  const game={cols:24,rows:14,seed:42,moves:'uurrddlluuuuu'+'r'.repeat(13),score:5,rules:2,bonusCount:1};
  const payload={...entry(100),game,publishDrawing:true};
  await call({...payload,game:{...game,bonusCount:4}},422);
  await call({...payload,game:{...game,score:20}},422);
  const board=await call(payload);
  assert.equal(board.mine.score,5);
  const art=await call(undefined,200,undefined,board.mine.work);
  assert.equal(art.bonusCount,1);
  assert.equal(art.score,5);
});

async function liveFixture(t) {
  const {identity} = await import('../leaderboard/rooms.mjs');
  const call=setup(t), code='ABCDEF23', keys={a:'a'.repeat(64),b:'b'.repeat(64)};
  // Both players pick up two regular items on the same route. Only A wins wave 0.
  const moves='rrrruuuu'+'l'.repeat(12);
  call.db.prepare(
    'INSERT INTO rooms(code,mode,seed,expires,start,akey,bkey,aname,bname,amoves,bmoves,'+
    'ascore,bscore,adone,bdone,claims) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).run(code,'live',1514,Date.now()+60000,Date.now()-60000,
    await identity(keys.a),await identity(keys.b),'A','B',moves,moves,7,2,1,1,'{"0":"a"}');
  const post = side=>({...entry(side==='a'?20:21),roomKey:keys[side],publishDrawing:true,
    game:{cols:15,rows:17,rules:1,seed:1514,moves,race:{code,side},
      bonusCount:side==='a'?1:0,score:side==='a'?7:2}});
  return {call,a:post('a'),b:post('b')};
}

test('same live route can rank for each seat and only the winner gets the shared bonus',async t=>{
  const {call,a,b}=await liveFixture(t);
  const first=await call(a),second=await call(b);
  assert(first.saved && second.saved);
  assert.deepEqual(second.rows.map(r=>r.score),[7,2]);
  assert.equal((await call({...a,key:'f'.repeat(64)},409)).error,'duplicate');
  const expected=Game.verifiedGame({...b.game,score:2}).drawing();
  for (const [record,count] of [[first,1],[second,0]]) {
    const art=await call(undefined,200,undefined,record.mine.work);
    assert.equal(art.bonusCount,count);
    assert.equal(art.score,2+5*count);
    assert.deepEqual(art.drawing,expected);
    assert.deepEqual(Object.keys(art).sort(),['bonusCount','date','drawing','name','rank','score']);
  }
});

test('live submissions require a valid seat, finished replay and confirmed target hits',async t=>{
  const {call,a,b}=await liveFixture(t);
  for (const roomKey of [undefined,a.key,b.roomKey]) await call({...a,roomKey},422);
  for (const patch of [{race:null},{race:{...a.game.race,side:'b'}},{rules:2},{seed:0},
    {race:{...a.game.race,code:'ZZZZZZZZ'}},{bonusCount:0},{score:2},{moves:'rrrrrrrr'}]) {
    await call({...a,game:{...a.game,...patch}},422);
  }
  for (const change of ["mode='async'",'expires=0','adone=0',"claims='{}'",`claims='{"1":"a"}'`]) {
    call.db.exec('SAVEPOINT fixture; UPDATE rooms SET '+change);
    await call(a,422);
    call.db.exec('ROLLBACK TO fixture; RELEASE fixture');
  }
  // A stored and submitted score cannot replace a genuine base-game replay.
  call.db.exec('UPDATE rooms SET ascore=10');
  await call({...a,game:{...a.game,score:10}},422);
  assert.equal((await call()).total,0);
});

test('a tied async challenge accepts both verified replays even with identical moves',async t=>{
  const {call,a,b}=await liveFixture(t);
  call.db.exec("UPDATE rooms SET mode='async',start=NULL,claims='{}',ascore=1,bscore=1,amoves='rrrrrrrr',bmoves='rrrrrrrr'");
  for (const data of [a,b]) {
    const game={...data.game,rules:2,moves:'rrrrrrrr',bonusCount:0,score:1};
    await call({...data,game,roomKey:'e'.repeat(64)},422);
    await call({...data,game:{...game,bonusCount:1}},422);
    assert.equal((await call({...data,game})).saved,true);
  }
  assert.equal((await call()).total,2);
});

test('previous room rounds stay verifiable without letting ranks cross between rounds',async t=>{
  const {call,a,b}=await liveFixture(t);
  const second=side=>({...side,game:{...side.game,race:{...side.game.race,round:2}}});
  await call(second(a),422);
  call.db.exec("UPDATE rooms SET code=code||':1'");
  const result=await call(a);
  assert.equal(result.mine.score,7);
  assert.equal((await call(undefined,200,undefined,result.mine.work)).bonusCount,1);
  await call({...a,key:'e'.repeat(64),game:{...a.game,race:{...a.game.race,round:1}}},409);
  await call({...a,game:{...a.game,race:{...a.game.race,round:-1}}},422);
  call.db.exec("UPDATE rooms SET round=2,code='ABCDEF23'");
  await call(b,422);
  assert.equal((await call(second(b))).mine.score,2);
});

test('renaming changes only the current player signature, never the best work, rank or achievement time', async t=>{
  const call=setup(t),best={...entry(3,2),publishDrawing:true};
  const {mine}=await call(best);
  const rename={action:'rename',key:best.key,name:'　新名字　'};
  const before=call.db.prepare('SELECT * FROM scores').get();
  await call({...rename,name:'<test>'},400);
  assert.equal((await call({...rename,key:entry(4).key})).mine,null);
  assert.deepEqual((await call(rename)).mine,{...mine,name:'新名字'});
  assert.equal((await call(undefined,200,undefined,mine.work)).name,'新名字');
  const lower=await call({...entry(4),name:'再换一个',key:best.key,rename:true,publishDrawing:true});
  assert.equal(lower.saved,false);
  assert.deepEqual(lower.mine,{...mine,name:'再换一个'});
  assert.deepEqual({...call.db.prepare('SELECT * FROM scores').get()},{...before,name:'再换一个'});
});
