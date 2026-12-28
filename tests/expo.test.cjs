const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {expo}=require('../leaderboard/expo.mjs');
const Game=require('../docs/engine.js');
const week=Date.UTC(2026,11,27,16), day=86400000;
const key=n=>n.toString(16).padStart(64,'0');
const id=n=>createHash('sha256').update(key(n)).digest('hex');
function setup(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  let now=week+10000;
  t.mock.method(Date,'now',()=>now);
  function time(n){now=n}
  for(const name of ['schema','add-works','add-expo'])db.exec(readFileSync(require.resolve('../leaderboard/'+name+'.sql'),'utf8'));
  const binding={
    prepare(sql){
      const stmt=db.prepare(sql);
      const bound=(...args)=>()=>stmt.columns().length?{results:stmt.all(...args)}:{meta:stmt.run(...args)};
      return Object.assign(bound(),{bind:bound});
    },
    batch(qs){
      db.exec('BEGIN');
      try{const results=qs.map(q=>q());db.exec('COMMIT');return results}
      catch(e){db.exec('ROLLBACK');throw e}
    }
  };
  function publish(n,{steps=n+4,distance=n+4,bonusCount=0,publicArt=true}={}){
    const work=publicArt?crypto.randomUUID():null;
    const edges=Array.from({length:distance},(_,i)=>[i,0,i+1,0]);
    const art=publicArt?JSON.stringify({date:'2026-12-28',bonusCount,
      drawing:{steps,first:{x:0,y:0},last:{x:distance,y:0},edges}}):null;
    db.prepare('INSERT OR REPLACE INTO scores(player,name,score,run,achieved,work_id,drawing) VALUES(?,?,?,?,?,?,?)')
      .run(id(n),'参赛蛇'+n,n,'run'+n,now,work,art);
    return work;
  }
  async function call(action,player=9,extra={},status=200,headers={}){
    const res=await expo(new Request('https://example.com/api/expo',{
      method:'POST',headers:{origin:'https://thegllrf.github.io',...headers},
      body:JSON.stringify({action,key:key(player),...extra})
    }),binding,Game);
    const data=await res.json();
    assert([status].flat().includes(res.status),action+' replied '+res.status+' '+JSON.stringify(data));
    assert.equal(res.headers.get('cache-control'),'no-store');
    return data;
  }
  return {db,call,publish,time};
}
test('empty show and private scores do not invent works or prizes',async t=>{
  const {call,publish}=setup(t);
  publish(1,{publicArt:false});
  assert.equal((await call('gallery')).total,0);
  assert.equal((await call('blind')).pair,null);
  assert.deepEqual(await call('status'),{won:false,awards:[]});
  const result=await call('awards');
  assert.equal(result.winners.length,5);
  assert(result.winners.every(r=>!r.winner));
});
test('blind ballots omit identities, exclude own work and can reveal only a valid choice',async t=>{
  const {call,publish}=setup(t);
  const own=publish(9),others=[publish(1),publish(2)];
  const {pair}=await call('blind');
  assert.deepEqual(Object.keys(pair).sort(),['choices','token']);
  assert(pair.choices.every(edges=>Array.isArray(edges)&&edges.every(e=>e.length===4)));
  assert.deepEqual((await call('blind')).pair,pair);
  const vote={token:pair.token,side:0,week};
  assert.equal((await call('vote',8,vote,409)).error,'stale');
  await call('vote',9,{...vote,side:2},400);
  const result=await call('vote',9,vote);
  assert.equal(result.works[0].wins,1);
  assert(result.works.every(w=>others.includes(w.work)&&w.name&&w.score));
  assert.deepEqual(result.works.map(w=>w.edges),pair.choices);
  assert.equal((await call('vote',9,{...vote,side:1},409)).error,'duplicate');
  await call('like',9,{work:result.works[0].work,week},409);
  assert.equal((await call('like',9,{work:own,week},403)).error,'self');
  assert.equal((await call('blind')).pair,null);
});
test('withdrawals, changed works, token expiry and competing votes invalidate stale ballots',async t=>{
  const {call,publish,db,time}=setup(t);
  const old=publish(1);publish(2);
  const ballot=async()=>({week,side:0,token:(await call('blind')).pair.token});
  const initial=await ballot();
  const next=publish(1);
  await call('vote',9,initial,409);await call('like',9,{week,work:old},409);
  const expired=await ballot();
  time(week+700000);await call('vote',9,expired,409);
  const before=await ballot();
  const likes=await Promise.all(Array.from({length:2},()=>call('like',9,{week,work:next},[200,409])));
  assert.equal(likes.filter(r=>r.error==='duplicate').length,1);
  assert.equal(likes.find(r=>r.works).works[0].likes,1);
  await call('vote',9,before,409);
  db.prepare('DELETE FROM scores WHERE player=?').run(id(1));
  assert.equal((await call('gallery')).total,1);
  const replacement=publish(1);
  assert.equal((await call('gallery')).works.find(w=>w.work===replacement).votes,0);
});
test('Monday 00:00 Beijing closes voting and freezes five categories; removal hides public identity',async t=>{
  const {call,publish,time,db}=setup(t);
  const a=publish(1,{steps:14,distance:7,bonusCount:3}),b=publish(2);
  const {pair}=await call('blind');
  await call('vote',9,{week,token:pair.token,side:pair.choices.findIndex(e=>e.length===7)});
  time(week+7*day-1);
  await call('like',3,{week,work:b});
  assert.equal((await call('gallery')).week,week);
  time(week+7*day);
  assert.equal((await call('gallery')).week,week+7*day);
  await call('like',3,{week,work:b},409);
  const data=await call('awards',1);
  assert.equal(data.week,week);
  assert.deepEqual(data.winners.map(w=>w.winner.work),[a,a,a,b,a]);
  assert.deepEqual(data.winners.map(w=>w.winner.value),[1,7,3,1,7]);
  assert(data.won);assert.equal(data.awards.length,4);
  await call('like',3,{week:week+7*day,work:b});
  db.prepare('DELETE FROM scores WHERE player=?').run(id(1));
  const after=await call('awards',1);
  assert.equal(after.winners[0].winner,null);assert(after.winners[0].withdrawn);
  assert(!JSON.stringify(after).includes('参赛蛇1'));
  assert((await call('status',1)).won);
  time(week+14*day);
  assert((await call('status',1)).won,'earned skin survives changes to weekly results');
});
test('bounded payloads, pagination and throttling',async t=>{
  const {call,publish,time}=setup(t);
  await call('gallery',9,{key:'bad'},400);
  await call('gallery',9,{page:-1},400);
  await call('gallery',9,{padding:'x'.repeat(1200)},400);
  await call('status',9,{},403,{origin:'https://other.example'});
  const works=Array.from({length:32},(_,i)=>publish(i+10));
  assert.equal((await call('gallery')).works.length,6);
  assert.equal((await call('gallery',9,{page:5})).works.length,2);
  for(let i=0;i<30;i++){
    if(i===10)await call('like',9,{week,work:works[i]},429);
    time(week+10000+Math.floor(i/10)*65000);
    await call('like',9,{week,work:works[i]});
  }
  time(week+300000);
  assert((await call('blind')).limited);
  await call('like',9,{week,work:works[30]},429);
});
test('short-lived network limits bound voting across fresh browser identities',async t=>{
  const {call,publish,db,time}=setup(t);
  const work=publish(1),headers={'CF-Connecting-IP':'192.0.2.123'};
  for(let i=10;i<70;i++)await call('like',i,{week,work},200,headers);
  assert.equal((await call('like',70,{week,work},429,headers)).error,'limit');
  assert(!db.prepare('SELECT source FROM expo_votes LIMIT 1').get().source.includes('192.0.2.123'));
  time(week+71000);
  await call('like',70,{week,work},200,headers);
});
test('removing either side before voting cancels the ballot without revealing either identity',async t=>{
  const {call,publish,db}=setup(t);
  const a=publish(1); publish(2);
  const {pair}=await call('blind');
  db.prepare('DELETE FROM scores WHERE work_id=?').run(a);
  const result=await call('vote',9,{token:pair.token,week,side:0},409);
  assert.deepEqual(result,{error:'stale'});
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM expo_votes').get().n,0);
});
