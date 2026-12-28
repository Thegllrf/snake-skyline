const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const Game=require('../docs/engine.js');
const path='rrrruuuulllldddd'.repeat(12), delay=180;

async function harness(pre=0,mode='live'){
  let head=null,now=0,clock,g,peer,target;
  const noop=()=>{}, calls=[], notices=[], replies=[];
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop}),
    moveTo(x,y){head=[x/20-.5,y/20-.5]}},{get(o,k){return o[k]??noop}});
  const elements = {};
  const node=name=>elements[name]??={
    isConnected:true,dataset:{},replaceChildren:noop,textContent:'',value:'',classList:{remove:noop,toggle:noop},
    querySelectorAll:()=>[],getBoundingClientRect:()=>({width:300,height:340}),getContext:()=>ctx};
  const world={SnakeGame:Game,Architect:{episodes:250},location:{protocol:'https:'},AbortController,
    document:{getElementById:id=>id==='matchResult'||id==='rejoin'?null:node(id),createElement:()=>node('image')},
    performance:{now:()=>now},devicePixelRatio:3,drawGrandma:()=>{target=true},Art:{food:noop,cap:noop},
    setTimeout(fn,ms){if(ms===5500)return -1;clock={fn,ms};return clock},clearTimeout(t){if(t===clock)clock=null},
    async fetch(url,{body}){
      if(JSON.parse(body).action==='list')return {ok:true,json:async()=>({rooms:[]})};
      calls.push(JSON.parse(body)); const rep=replies.shift();if(rep instanceof Error)throw rep;
      return {ok:true,json:async()=>rep};
    }};
  world.window=world;
  vm.createContext(world);
  for(const file of ['duel','opponent'])vm.runInContext(fs.readFileSync(__dirname+'/../docs/'+file+'.js','utf8'),world);
  const paint=world.paintOpponent;world.paintOpponent=(...args)=>{peer=args[1];return paint(...args)};
  const duel=world.makeDuel({begin:game=>g=game,panel:noop,unlock:noop,save:noop,read:(k,d)=>k==='roomKey'?'a'.repeat(64):d,notify:n=>notices.push(n)});
  const response=(limit,claims={},score=0)=>({side:'a',mode,code:'ABCD1234',seed:86,now:9000,start:500,claims,
    a:{moves:path.slice(0,pre||8),score:1,done:false,name:'You'},
    b:{moves:path.slice(0,limit),score,done:false,name:'Them'}});
  duel.open();
  replies.push(response(pre));await node('createLive').onclick();
  function draw(ts) {now=ts;target=false;duel.draw(ts,false);return {moves:peer.moves,score:peer.score,head,target};}
  async function sync(reply){replies.push(reply);await clock.fn();}
  return {draw,sync,replies,response,node,duel,g,calls,notices,get delay(){return clock.ms}};
}

test('one fresh packet with five turns walks only verified cells at 180ms; no duplicate advancement',async()=>{
  const h=await harness();
  assert.equal(h.delay,360);
  assert.deepEqual(h.draw(0).head,[7,8]);
  assert.equal(h.node('opponent').width,600);
  await h.sync(h.response(5,{},1));
  assert.match(h.node('rightLabel').textContent,/1 分/);
  assert.equal(h.draw(360).moves,'r');
  assert.deepEqual(h.draw(450).head,[7.5,8]);
  assert.deepEqual(h.draw(540).head,[8,8]);
  await h.sync(h.response(5,{},1));
  assert.deepEqual(h.draw(720).head,[9,8]);
  assert.deepEqual(h.draw(900).head,[10,8]);
  assert.deepEqual(h.draw(1080).head,[11,8]);
  assert.deepEqual(h.draw(1170).head,[11,7.5]);
  assert.deepEqual(h.draw(1260).head,[11,7]);
  assert.equal(h.draw(3000).moves,'rrrru');
  assert.equal(h.calls[1].moves,undefined);
});
test('weak connection, stale replies and new claims preserve the cursor; both targets disappear immediately',async()=>{
  const h=await harness();
  assert(h.draw(0).target);
  assert(h.duel.bonus(h.g));
  await h.sync(new Error('lost network'));
  assert.equal(h.delay,500);
  await h.sync(new Error('lost network'));
  assert.equal(h.delay,1000);
  await h.sync(h.response(10,{0:'b'},6));
  assert.match(h.node('rightLabel').textContent,/6 分/);
  assert.equal(h.draw(2000).target,false);
  assert.equal(h.duel.bonus(h.g),null);
  await h.sync(h.response(3));
  assert.deepEqual(h.notices,[false]);
  assert.equal(h.draw(10000).moves,'rr');
  assert.equal(h.draw(10000).target,false);
  assert.deepEqual(h.draw(10090).head,[8.5,8]);
  await h.sync(h.response(10,{0:'b'},6));
  for(let i=2;i<=10;i++)h.draw(10000+(i-1)*delay);
  assert.equal(h.draw(13000).moves,path.slice(0,10));
  assert.equal(h.draw(13000).score,6);
  assert.deepEqual(h.notices,[false]);
});
test('rejoining at tick 170 resumes there; high scores never accelerate live interpolation',async()=>{
  const h=await harness(170);
  assert.equal(h.draw(0).moves,path.slice(0,170));
  await h.sync(h.response(175,{0:'b',1:'b'},11));
  assert.match(h.node('rightLabel').textContent,/11 分/);
  const a=h.draw(200),b=h.draw(290),c=h.draw(380);
  assert.equal(a.moves.length,171);
  assert.equal(a.score,11);
  assert.equal(c.moves.length,172);
  assert.deepEqual(b.head,a.head.map((x,i)=>(x+c.head[i])/2));
  assert.equal(Math.abs(a.head[0]-b.head[0])+Math.abs(a.head[1]-b.head[1]),.5);
});
test('local award is applied once and submitted even if rival has a long pending queue',async()=>{
  const h=await harness();
  h.g.turn('left');h.g.step();h.g.step();
  await h.sync(h.response(10,{0:'a'},1));
  await h.sync(h.response(10,{0:'a'},1));
  assert.equal(h.g.score,6);assert.equal(h.g.bonusCount,1);
  assert.equal(h.calls[1].moves,path.slice(0,10));
  assert.deepEqual(h.notices,[true]);
});
test('final sync with completed own game is independent from queued movements',async()=>{
  const h=await harness();
  while (h.g.state==='playing') h.g.step();
  const r=h.response(13,{0:'b'},6);
  r.a={...r.a,done:true,moves:h.g.moves};
  h.replies.push(r);
  await h.duel.finish();
  assert.equal(h.g.state,'over');
  assert.equal(h.calls.at(-1).moves,h.g.moves);
  const verified=h.duel.restore({cols:15,rows:17,moves:h.g.moves,rules:1,seed:86,race:h.g.race,score:h.g.score,bonusCount:0});
  assert.equal(verified.state,'over');
  assert.equal(verified.score,h.g.score);
});
test('a locally restored room result submits its final move before ranking and rejects a mismatched score',async()=>{
  const h=await harness();
  while(h.g.state==='playing')h.g.step();
  const r=h.response(13,{0:'b'},6);
  r.a={...r.a,done:true,moves:h.g.moves,score:h.g.score};
  h.duel.clear();
  h.replies.push(r);
  const key=await h.duel.confirmRoom(h.g);
  assert.equal(key,'a'.repeat(64));
  assert.equal(h.calls.at(-1).moves,h.g.moves);
  h.replies.push({...r,a:{...r.a,score:h.g.score+5}});
  await assert.rejects(h.duel.confirmRoom(h.g),/房间成绩已更新/);
});

test('a late shared pickup reconciles only the same seat, seed, round and terminal replay, once',async()=>{
  const h=await harness();
  h.g.turn('left');while(h.g.state==='playing')h.g.step();
  const r=h.response(8,{0:'a'},1);
  r.a={...r.a,done:true,moves:h.g.moves,score:6};
  h.duel.clear();
  for(const patch of [{code:'OTHER'},{side:'b'},{round:2},{seed:87},{claims:{0:'b'}},
    {a:{...r.a,done:false}},{a:{...r.a,moves:'rrrrrrrr'}},{a:{...r.a,score:7}}]){
    h.replies.push({...r,...patch});
    await assert.rejects(h.duel.confirmRoom(h.g),/房间成绩已更新/);
    assert.equal(h.g.score,1);assert.equal(h.g.bonusCount,0);
  }
  for(let i=0;i<2;i++){
    h.replies.push(r);await h.duel.confirmRoom(h.g);
    assert.equal(h.g.score,6);assert.equal(h.g.bonusCount,1);
    assert.equal(h.g.roomConfirmed,true);
  }
});
