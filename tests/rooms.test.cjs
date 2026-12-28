const {test} = require('node:test');
const assert = require('node:assert/strict');
const {DatabaseSync} = require('node:sqlite');
const {readFileSync} = require('node:fs');
const Game = require('../docs/engine.js');

const host = {key:'a'.repeat(64),name:'房主 A'};
const guest = {key:'b'.repeat(64),name:'挑战者 B'};
const other = {key:'c'.repeat(64),name:'第三位'};
const origin = 'https://thegllrf.github.io';

async function setup(t) {
  const {rooms} = await import('../leaderboard/rooms.mjs');
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(readFileSync(require.resolve('../leaderboard/add-rooms.sql'),'utf8'));
  db.exec(readFileSync(require.resolve('../leaderboard/add-elo.sql'),'utf8'));
  db.exec(readFileSync(require.resolve('../leaderboard/add-spectate.sql'),'utf8'));
  // This adapter can hold simultaneous reads open until both see the same row.
  let gate;
  const race = () => {
    let release;
    const signal = new Promise(resolve=>{release=resolve;});
    gate = {signal,release,waiting:0};
  };
  const binding = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {all:()=>({results:stmt.all()}),bind(...args) {
        return {
          async first() {
            const row = stmt.get(...args);
            if (gate && sql.startsWith('SELECT')) {
              if (++gate.waiting === 2) {
                gate.release(); gate=null;
              } else await gate.signal;
            }
            return row ?? null;
          },
          all() {return stmt.columns().length?{results:stmt.all(...args)}:{meta:stmt.run(...args)};},
        };
      }};
    },
    batch(stmts) {
      db.exec('BEGIN');
      try {
        const results=stmts.map(s=>s.all());
        db.exec('COMMIT');
        return results;
      } catch(e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
  function request(data,method='POST',from=origin) {
    const body = typeof data === 'string' ? data : JSON.stringify(data);
    const req = new Request('https://game.example/api/rooms',{
      method, headers:{origin:from,'Content-Type':'text/plain'},body,
    });
    return rooms(req,binding,Game);
  }
  async function call(data,status=200) {
    const res = await request(data);
    const room = await res.json();
    assert.equal(res.status,status,JSON.stringify(room));
    if (status===200 && data.action==='list') {
      assert.deepEqual(Object.keys(room),['rooms']);
      for (const entry of room.rooms) {
        assert.deepEqual(Object.keys(entry).sort(),['code','locked','name','own','title']);
        for (const flag of ['own','locked']) assert.equal(typeof entry[flag],'boolean');
      }
    } else if (status===200 && data.action==='leave') {
      assert.deepEqual(room,{left:true});
    } else if (status===200) {
      assert.deepEqual(Object.keys(room).filter(k=>!['ratings','watchable','cheers'].includes(k)).sort(),['a','b','claims','code','expires','listed','lobby','locked',
        'mode','now','round','seed','side','start','title']);
      if (room.ratings) {
        assert.deepEqual(Object.keys(room.ratings).sort(),['a','b']);
        for (const rating of Object.values(room.ratings).filter(Boolean)) {
          assert.deepEqual(Object.keys(rating).sort(),['delta','rating']);
        }
      }
      for (const flag of ['lobby','listed','locked']) assert.equal(typeof room[flag],'boolean');
      assert.equal(typeof room.title,'string');
      assert(Number.isSafeInteger(room.round) && room.round>=1);
      assert.match(room.code,/^[A-HJ-NP-Z2-9]{8}$/);
      for (const p of [room.a,room.b].filter(Boolean)) {
        assert.deepEqual(Object.keys(p).filter(k=>!['badge','deadline','forfeit'].includes(k)).sort(),['done','moves','name','ready','score','time']);
        assert.equal(typeof p.done,'boolean');
        assert.equal(typeof p.ready,'boolean');
      }
    }
    return room;
  }
  async function stands(data,status=200,from=origin) {
    const {spectate}=await import('../leaderboard/spectate.mjs');
    const response=await spectate(new Request('https://game.example/api/spectate',{
      method:'POST',headers:{origin:from},body:JSON.stringify(data),
    }),binding,Game);
    const result=await response.json();
    if(status===null)return response.status;
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  return {db,request,call,race,stands,binding};
}

test('live room has one shared countdown, two independent boards and reconnectable seats',async t=>{
  const {db,call} = await setup(t);
  const room = await call({...host,action:'create',mode:'live',code:'XXXXXXXX',seed:0});
  const {code,seed,expires} = room;
  assert.match(code,/^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(room.side,'a');
  assert.equal(room.start,null);
  assert.equal(room.b,null);
  assert.equal(expires-room.a.time,2*3600000);
  assert.equal((await call({...host,action:'sync',code,moves:'r'},409)).error,'waiting');
  const joined = await call({...guest,action:'join',code:code.toLowerCase()});
  assert.equal(joined.side,'b');
  assert.equal(joined.start,joined.b.time+4500);
  assert.equal(joined.seed,seed);
  const again = await call({key:guest.key,action:'join',code});
  assert.equal(again.start,joined.start);
  assert.equal(again.b.name,guest.name);
  assert.equal((await call({...host,action:'join',code})).side,'a');
  assert.equal((await call({...other,action:'join',code},409)).error,'full');
  assert.equal((await call({...other,action:'sync',code},403)).error,'invalid');
  assert.equal((await call({...guest,action:'sync',code,moves:'r'},409)).error,'early');

  const keys = db.prepare('SELECT akey,bkey FROM rooms').get();
  assert.notEqual(keys.akey,host.key);
  assert.notEqual(keys.bkey,guest.key);
  assert.notEqual(keys.akey,keys.bkey);
  db.prepare('UPDATE rooms SET start=?').run(Date.now()-10000);
  const first = await call({...host,action:'sync',code,moves:'rrrr',score:999,side:'b',done:true});
  assert.equal(first.a.score,1);
  assert.equal(first.a.done,false);
  assert.equal(first.b.moves,'');
  const second = await call({...guest,action:'sync',code,moves:'uu'});
  assert.deepEqual(second.a,first.a);
  assert.equal(second.b.moves,'uu');
  const old = db.prepare('SELECT total_changes() AS n').get().n;
  assert.deepEqual((await call({...host,action:'sync',code})).b,second.b);
  await call({...guest,action:'sync',code,moves:'uu'});
  assert.equal(db.prepare('SELECT total_changes() AS n').get().n,old);
});

test('async challenge opens after host finishes and replays cannot be replaced or extended past death',async t=>{
  const {call} = await setup(t);
  const room = await call({...host,action:'create',mode:'async'});
  const {code} = room;
  assert.equal(room.expires-room.a.time,7*86400000);
  const invite = {...guest,action:'join',code};
  const play = {...host,action:'sync',code};
  assert.equal((await call(invite,409)).error,'waiting');
  await call({...play,moves:'rrr'});
  for (const moves of ['','rr','rru','rrrl','rrrU','rrrrrrrrr']) {
    assert.equal((await call({...play,moves},422)).error,'replay');
  }
  const complete = await call({...play,moves:'rrrrrrrr'});
  assert.equal(complete.a.done,true);
  assert.deepEqual((await call({...play,moves:complete.a.moves})).a,complete.a);
  assert.equal((await call({...play,moves:complete.a.moves+'r'},422)).error,'replay');
  const joined = await call(invite);
  assert.equal(joined.start,null);
  assert.equal(joined.side,'b');
  assert.deepEqual(joined.a,complete.a);
  const answer = await call({...guest,action:'sync',code,moves:'u'.repeat(9)});
  assert.equal(answer.b.score,0);
  assert.equal(answer.b.done,true);
  assert.deepEqual((await call(play)).b,answer.b);
});

test('simultaneous joins and competing move prefixes cannot overwrite a seat',async t=>{
  const {call,request,race} = await setup(t);
  const {code} = await call({...host,action:'create',mode:'live'});
  race();
  const joins = await Promise.all([guest,other].map(player=>request({...player,action:'join',code})));
  assert.deepEqual(joins.map(r=>r.status).sort(),[200,409]);
  const winner = [guest,other][joins.findIndex(r=>r.status===200)];
  assert.equal((await call({...host,action:'sync',code})).b.name,winner.name);

  const asyncRoom = await call({...host,action:'create',mode:'async'});
  const post = {...host,action:'sync',code:asyncRoom.code};
  race();
  const writes = await Promise.all(['rr','uu'].map(moves=>request({...post,moves})));
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,422]);
  const saved = await writes.find(r=>r.ok).json();
  assert.deepEqual((await call(post)).a,saved.a);
});

test('invalid payloads, cross-origin requests and expired rooms fail closed',async t=>{
  const {db,request,call} = await setup(t);
  const create = {...host,action:'create',mode:'live'};
  const options = await request(undefined,'OPTIONS');
  assert.equal(options.status,204);
  assert.equal(options.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await request(undefined,'GET')).status,405);
  assert.equal((await request(create,'POST','https://fake.example')).status,403);
  for (const invalid of ['{','x'.repeat(40000),{...create,key:'a'},{...create,mode:'other'},
    {...create,action:'join',code:'00O011II'},{...create,action:'leave'}]) {
    assert.equal((await call(invalid,400)).error,'invalid');
  }
  assert.equal((await call({...create,name:'<img>'},400)).error,'name');
  const {code} = await call(create);
  assert.equal((await call({...guest,action:'join',code,name:' '},400)).error,'name');
  const sync = {...host,action:'sync',code};
  assert.equal((await call({...sync,moves:'r'.repeat(30001)},422)).error,'replay');
  db.exec('UPDATE rooms SET expires=0');
  assert.equal((await call(sync,404)).error,'missing');
  assert.equal((await call({...guest,action:'join',code},404)).error,'missing');
  await call(create);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM rooms').get().count,1);
});

test('shared live pickups reward only the first accepted player in each wave',async t=>{
  const {db,call,race} = await setup(t);
  const {code} = await call({...host,action:'create',mode:'live'});
  await call({...guest,action:'join',code});
  const sync = (player,moves) => ({...player,action:'sync',code,moves});
  // Seed 86 hits wave zero on steps 10, 40 and 60, and wave one on step 170.
  const path = 'rrrruuuulllldddd'.repeat(11);
  db.prepare('UPDATE rooms SET seed=86, start=?').run(Date.now()-500);
  assert.equal((await call(sync(host,path),409)).error,'early');
  db.prepare('UPDATE rooms SET start=?').run(Date.now()-60000);
  const before = await call({...sync(host,path.slice(0,9)),claims:{0:'a'},score:500});
  assert.deepEqual(before.claims,{});
  assert.equal(before.a.score,1);

  race();
  await Promise.all([call(sync(host,path.slice(0,10))),call(sync(guest,path.slice(0,10)))]);
  const shared = await call(sync(host));
  assert.equal(shared.a.moves,shared.b.moves);
  const first = shared.claims[0], second = first==='a' ? 'b' : 'a';
  const players = {a:host,b:guest};
  assert.equal(shared[first].score,6);
  assert.equal(shared[second].score,1);
  const repeat = await call(sync(players[first],path.slice(0,60)));
  assert.equal(repeat[first].score,6);
  assert.deepEqual(repeat.claims,{0:first});
  const reconnect = await call({...players[second],action:'join',code});
  assert.equal(reconnect[second].moves,path.slice(0,10));
  // Send all unsynced moves after reconnecting, including a later target.
  const catchUp = await call(sync(players[second],path));
  assert.deepEqual(catchUp.claims,{0:first,1:second});
  assert.equal(catchUp[second].score,6);
  const result = await call(sync(players[first],path));
  assert.equal(result.a.score,6);
  assert.equal(result.b.score,6);
  assert.deepEqual(result.claims,catchUp.claims);
});

test('a live pickup can coincide with regular food; async keeps independent rules 2 bonuses',async t=>{
  const {db,call} = await setup(t);
  const {code} = await call({...host,action:'create',mode:'live'});
  await call({...guest,action:'join',code});
  const live = {action:'sync',code,moves:'rrrruuuul'};
  db.prepare('UPDATE rooms SET seed=1514,start=?').run(Date.now()-10000);
  const result = await call({...host,...live});
  assert.deepEqual(result.claims,{0:'a'});
  assert.equal(result.a.score,7);
  assert.equal((await call({...guest,...live})).b.score,2);

  const asyncRoom = await call({...host,action:'create',mode:'async'});
  db.prepare('UPDATE rooms SET seed=0 WHERE code=?').run(asyncRoom.code);
  const moves = 'rrrruuuulllldddd'.repeat(11)+'rrrrrrrr';
  const a = await call({...host,action:'sync',code:asyncRoom.code,moves});
  assert.equal(a.a.done,true);
  assert.equal(a.a.score,6);
  await call({...guest,action:'join',code:asyncRoom.code});
  const b = await call({...guest,action:'sync',code:asyncRoom.code,moves});
  assert.equal(b.b.score,6);
  assert.deepEqual(b.claims,{});
});

async function completed(t,mode='live') {
  const fixture=await setup(t);
  const {db,call}=fixture;
  const {code}=await call({...host,action:'create',mode});
  const vote=(player,ready=true,round=1)=>({action:'rematch',...player,code,round,ready});
  const sync=(player,moves,round)=>({action:'sync',...player,code,round,moves});
  await call(vote(host),409);
  if (mode==='live') {
    await call({...guest,action:'join',code});
    db.prepare('UPDATE rooms SET seed=1514,start=?').run(Date.now()-15000);
  }
  await call(sync(host,mode==='live'?'rrrruuuu'+'l'.repeat(12):'rrrrrrrr'));
  if (mode==='async') await call({...guest,action:'join',code});
  await call(vote(host),409);
  const first=await call(sync(guest,'rrrrrrrr'));
  assert(first.a.done && first.b.done);
  assert(!first.a.ready && !first.b.ready);
  return {...fixture,code,first,vote,sync};
}

test('simultaneous live rematch votes archive once and reset the same two seats',async t=>{
  const {db,code,first,call,vote,sync,race}=await completed(t);
  assert.deepEqual(first.claims,{0:'a'});
  race();
  const results=await Promise.all([call(vote(host)),call(vote(guest))]);
  assert.deepEqual(results.map(r=>r.round).sort(),[1,2]);
  const next=await call(sync(guest,undefined,1));
  assert.equal(next.round,2);
  assert.equal(next.code,code);
  assert.equal(next.expires,first.expires);
  assert.notEqual(next.seed,first.seed);
  assert.equal(next.start,next.a.time+4500);
  assert.equal(next.start,next.b.time+4500);
  assert.deepEqual(next.claims,{});
  for (const side of ['a','b']) {
    assert.deepEqual(next[side],{name:first[side].name,time:next.start-4500,
      moves:'',score:0,done:false,ready:false});
  }
  assert.equal((await call(sync(host,'r',2),409)).error,'early');
  const retry=await call(vote(guest));
  assert.equal(retry.round,2);
  assert.equal(retry.start,next.start);
  assert.equal(retry.seed,next.seed);
  assert.equal((await call(vote(host,false))).a.ready,false);
  const rejoin=await call({...guest,action:'join',code});
  assert.equal(rejoin.round,2);
  assert.equal(rejoin.side,'b');
  assert.equal((await call({...other,action:'join',code},409)).error,'full');
  assert.deepEqual(db.prepare('SELECT code FROM rooms ORDER BY code').all().map(r=>r.code),[code,code+':1']);

  // Legacy retries refer to the first round only. Matching results can still rank.
  for (const round of [undefined,1]) {
    const archived=await call(sync(host,first.a.moves,round));
    assert.equal(archived.round,1);
    assert.equal(archived.code,code);
    assert.equal(archived.seed,first.seed);
    assert.deepEqual(archived.claims,first.claims);
    assert.equal(archived.a.score,first.a.score);
    assert.equal(archived.a.moves,first.a.moves);
    assert.equal(archived.a.time,first.a.time);
    assert.equal(archived.start,first.start);
    await call(sync(host,'rrrr',round),422);
  }
  await call(sync(host,'r',3),422);
  await call({...sync(host,first.a.moves,1),code:code+':1'},400);
  assert.equal((await call(sync(host))).a.moves,'');
});

test('ready can be canceled, expires after two minutes in live rooms and never renews on duplicate vote',async t=>{
  const {db,call,vote,sync}=await completed(t);
  await call(vote(other),403);
  for (const invalid of [{round:0},{round:undefined},{round:1.5},{round:2},{ready:undefined},
    {ready:1},{ready:'true'},{moves:''}]) await call({...vote(host),...invalid},400);
  assert.equal((await call(vote(host))).a.ready,true);
  const earlier=Date.now()-60000;
  db.prepare('UPDATE rooms SET aready=?').run(earlier);
  await call(vote(host));
  assert.equal(db.prepare('SELECT aready FROM rooms').get().aready,earlier);
  assert.equal((await call(vote(host,false))).a.ready,false);
  const waiting=await call(vote(guest));
  assert.equal(waiting.round,1);
  assert.equal(waiting.b.ready,true);
  db.prepare('UPDATE rooms SET bready=?').run(Date.now()-120001);
  assert.equal((await call(sync(host))).b.ready,false);
  assert.equal((await call(vote(host))).round,1);
  assert.equal((await call(vote(guest))).round,2);
});

test('async rematches keep the original host first and preserve each completed round',async t=>{
  const {db,code,call,vote,sync,first}=await completed(t,'async');
  const ready=await call(vote(guest));
  assert.equal(ready.b.ready,true);
  db.prepare('UPDATE rooms SET bready=?').run(Date.now()-86400000);
  assert.equal((await call(sync(host))).b.ready,true);
  const next=await call(vote(host));
  assert.equal(next.round,2);
  assert.equal(next.start,null);
  const guestJoin=await call({...guest,action:'join',code});
  assert.equal(guestJoin.side,'b');
  assert.equal(guestJoin.a.done,false);
  assert.equal((await call(sync(guest,'r',2),409)).error,'waiting');
  const finished=await call(sync(host,'u'.repeat(9),2));
  assert.equal(finished.a.done,true);
  assert.equal((await call(sync(guest,'rrrrrrrr',2))).b.done,true);
  await call(vote(host,true,2));
  const stale=await call(vote(host,false,1));
  assert.equal(stale.round,2);
  assert.equal(stale.a.ready,true);
  assert.equal((await call(vote(guest,true,2))).round,3);
  assert.equal((await call(sync(host,first.a.moves))).seed,first.seed);
  assert.equal((await call(sync(host,finished.a.moves,2))).seed,finished.seed);
  assert.equal((await call(sync(guest))).round,3);
  db.exec('UPDATE rooms SET expires=0');
  await call(sync(host,first.a.moves,1),404);
  await call(vote(host,true,3),404);
});

test('failed round reset rolls back both the archive and the triggering ready vote',async t=>{
  const {db,call,sync,vote,first}=await completed(t);
  await call(vote(host));
  db.exec("CREATE TRIGGER stop_reset BEFORE UPDATE OF round ON rooms BEGIN SELECT RAISE(ABORT,'failed'); END");
  assert.equal((await call(vote(guest),503)).error,'unavailable');
  assert.equal(db.prepare('SELECT count(*) AS n FROM rooms').get().n,1);
  const unchanged=await call(sync(guest));
  assert.equal(unchanged.round,1);
  assert.equal(unchanged.a.ready,true);
  assert.equal(unchanged.b.ready,false);
  assert.equal(unchanged.a.score,first.a.score);
  db.exec('DROP TRIGGER stop_reset');
  assert.equal((await call(vote(guest))).round,2);
});

const lobbyRequest={...host,action:'create',mode:'live',lobby:true,listed:true};
const listRequest={action:'list',key:guest.key};

test('rejoining changes only the owning seat ID, retaining custom titles and existing room progress',async t=>{
  const {call}=await setup(t);
  const {code}=await call(lobbyRequest);
  const rename=(player,name,room=code)=>({key:player.key,name,action:'join',code:room});
  const renamed=await call(rename(host,'新房主'));
  assert.equal(renamed.a.name,'新房主');
  assert.equal(renamed.title,'新房主的房间');
  assert.equal((await call(listRequest)).rooms[0].name,'新房主');
  const joined=await call(rename(guest,'小飞'));
  await call({...guest,action:'ready',code,round:1,ready:true});
  const changed=await call(rename(guest,' 小雨 '));
  assert.deepEqual(changed.b,{...joined.b,name:'小雨',ready:true});
  assert.equal(changed.a.name,'新房主');
  await call(rename(guest,' '),400);
  await call(rename(other,'抢座'),409);
  assert.equal((await call(rename(guest,undefined))).b.name,'小雨');
  const custom=await call({...lobbyRequest,title:'设计大赛'});
  assert.equal((await call(rename(host,'新同学',custom.code))).title,'设计大赛');
});

test('manual lobby requires two fresh votes for first start and protects the countdown from retries',async t=>{
  const {db,call,race}=await setup(t);
  const {code}=await call({...lobbyRequest,listed:false});
  const vote=(player,ready=true)=>({...player,action:'ready',code,round:1,ready});
  assert.equal((await call(vote(host))).a.ready,true);
  assert.equal((await call(vote(host,false))).a.ready,false);
  await call(vote(host));
  db.prepare('UPDATE rooms SET aready=?').run(Date.now()-120001);
  const joined=await call({...guest,action:'join',code});
  assert.equal(joined.start,null);
  assert.equal(joined.a.name,host.name);
  assert.equal(joined.b.name,guest.name);
  assert.equal(joined.a.ready,false);
  assert.equal((await call({...guest,action:'sync',code,moves:'r',round:1},409)).error,'waiting');
  await call(vote(other),403);
  await call({...vote(host),round:2},400);
  await call({...vote(host),ready:1},400);
  race();
  const results=await Promise.all([call(vote(host)),call(vote(guest))]);
  assert.equal(results.filter(r=>r.start===null).length,1);
  const started=results.find(r=>r.start!==null);
  assert(started.start-started.now>4000 && started.start-started.now<=4500);
  assert.equal(started.a.ready,false);
  assert.equal(started.b.ready,false);
  for(const retry of [vote(host),vote(guest,false),{...guest,action:'join',code}]) {
    assert.equal((await call(retry)).start,started.start);
  }
  db.prepare('UPDATE rooms SET start=?').run(Date.now()-10000);
  for(const player of [host,guest]) await call({...player,code,action:'sync',moves:'rrrrrrrr',round:1});
  for(const player of [host,guest]) await call({...player,code,action:'rematch',round:1,ready:true});
  const next=await call(vote(host));
  assert.equal(next.round,2);
  assert.equal(next.lobby,true);
  assert(next.start);
  assert.equal((await call({...host,code,action:'sync',round:1,moves:'rrrrrrrr'})).lobby,true);
});

test('listed rooms require recent host heartbeat, write at most every five seconds and close when filled',async t=>{
  const {db,call}=await setup(t);
  const created=await call({...lobbyRequest,title:'天际线决赛'});
  const {code}=created;
  assert(created.lobby && created.listed && !created.locked);
  const entry={code,name:host.name,title:'天际线决赛',locked:false,own:false};
  assert.deepEqual((await call(listRequest)).rooms,[entry]);
  assert.deepEqual((await call({...listRequest,key:host.key})).rooms,[{...entry,own:true}]);
  const seen=()=>db.prepare('SELECT seen FROM rooms').get().seen;
  const ping={...host,action:'sync',code};
  const join={...guest,action:'join',code,listed:true};
  const initial=seen();
  await call(ping);
  assert.equal(seen(),initial);
  db.prepare('UPDATE rooms SET seen=?').run(Date.now()-16000);
  assert.deepEqual((await call(listRequest)).rooms,[]);
  assert.equal((await call(join,409)).error,'offline');
  assert.equal((await call({...join,listed:false},409)).error,'offline');
  await call(ping);
  const recent=seen();
  assert(recent>Date.now()-1000);
  await call(ping);
  assert.equal(seen(),recent);
  const hostReady=await call({...host,action:'ready',code,round:1,ready:true});
  assert.equal(hostReady.a.ready,true);
  const lobby=await call(join);
  assert.equal(lobby.start,null);
  assert.equal(lobby.a.ready,true);
  assert.deepEqual((await call(listRequest)).rooms,[]);
  assert((await call({...guest,action:'ready',code,round:1,ready:true})).start);
  assert.equal((await call({...host,action:'unlist',code},409)).error,'full');
});

test('one listing per host, explicit withdrawal and private invitations stay independent',async t=>{
  const {db,call}=await setup(t);
  const a=await call(lobbyRequest);
  const b=await call(lobbyRequest);
  const privateRoom=await call({...lobbyRequest,listed:false});
  const legacy=await call({...host,action:'create',mode:'live'});
  assert.deepEqual((await call(listRequest)).rooms.map(r=>r.code),[b.code]);
  assert.equal((await call({...host,action:'sync',code:a.code})).listed,false);
  const unlist={...host,action:'unlist',code:b.code};
  await call({...unlist,key:guest.key},403);
  assert.equal((await call(unlist)).listed,false);
  assert.equal((await call(unlist)).listed,false);
  assert.deepEqual((await call(listRequest)).rooms,[]);
  assert.equal((await call({...guest,action:'join',code:b.code,listed:true},409)).error,'offline');
  db.exec('UPDATE rooms SET seen=0');
  const invited=await call({...guest,action:'join',code:privateRoom.code});
  assert.equal(invited.listed,false);
  assert.equal(invited.start,null);
  await call({...host,action:'ready',code:legacy.code,round:1,ready:true},400);
  assert((await call({...guest,action:'join',code:legacy.code})).start);
});

test('public listings exclude old, private and expired rooms and are capped at twenty',async t=>{
  const {db,call}=await setup(t);
  await call({...listRequest,key:undefined},400);
  for(const bad of [{lobby:false},{listed:1},{mode:'async'},{lobby:'true'}])await call({...lobbyRequest,...bad},400);
  for(let i=0;i<23;i++)await call({...lobbyRequest,key:i.toString(16).padStart(64,'0')});
  assert.equal((await call(listRequest)).rooms.length,20);
  db.exec('UPDATE rooms SET expires=0 WHERE code IN (SELECT code FROM rooms LIMIT 5)');
  assert.equal((await call(listRequest)).rooms.length,18);
});

test('locked public rooms keep credentials private and limit guesses without blocking returning seats',async t=>{
  const {call,db}=await setup(t);
  const open={...host,action:'create',mode:'live',lobby:true,listed:true,title:'设计系'};
  for(const password of ['123','    ','x'.repeat(25),false]){
    assert.equal((await call({...open,password},400)).error,'passwordLength');
  }
  const password='四月下雪',r=await call({...open,password});
  const join={action:'join',...guest,code:r.code};
  const listing=await call({...guest,action:'list'});
  assert.deepEqual(listing.rooms,[{code:r.code,locked:true,name:host.name,own:false,title:open.title}]);
  const {pass}=db.prepare('SELECT pass FROM rooms').get();
  assert(pass && !pass.includes(password));
  for(const response of [r,listing]){
    assert(!JSON.stringify(response).includes(password));
    assert(!JSON.stringify(response).includes(pass));
  }
  assert.equal((await call(join,403)).error,'password');
  for(let i=0;i<5;i++)assert.equal((await call({...join,password:'0000'},403)).error,'wrongPassword');
  assert.equal((await call({...join,password},429)).error,'locked');
  assert.equal((await call({...join,...host})).side,'a');
  db.exec('UPDATE rooms SET locktime=0');
  assert.equal((await call({...join,password})).side,'b');
  assert.equal((await call(join)).side,'b');
  assert.equal((await call({...guest,action:'list'})).rooms.length,0);
});

test('live round ratings survive retries and archive reads while asynchronous runs are unrated',async t=>{
  const {db,first,code,call,sync,vote}=await completed(t);
  assert.deepEqual(first.ratings,{a:{rating:1016,delta:16},b:{rating:984,delta:-16}});
  assert.deepEqual((await call({...host,action:'join',code})).ratings,first.ratings);
  await call(vote(host));await call(vote(guest));
  assert.deepEqual((await call(sync(guest,'rrrrrrrr',1))).ratings,first.ratings);
  assert.equal(db.prepare('SELECT count(*) AS n FROM elo_matches').get().n,1);
  assert.equal((await completed(t,'async')).first.ratings,undefined);
});

test('only public unlocked two-sided opt-in games can be watched, with no private history',async t=>{
  const {db,call,stands}=await setup(t);
  const list={action:'list'};
  await stands(list,403,'https://bad.example');
  await stands({action:'list',long:'X'.repeat(1024)},400);
  await stands({action:'sync',moves:'r'},400);
  for(const [options,allow] of [[{listed:false},true],[{password:'1234'},true],[{spectate:false},true],[{},false],[{},true]]){
    const {code}=await call({...lobbyRequest,spectate:true,...options});
    const watch={code,action:'watch'};
    await stands(watch,404);
    await call({...guest,code,action:'join',spectate:allow,password:options.password});
    await stands(watch,404);
    for(const player of [host,guest])await call({...player,code,action:'ready',ready:true,round:1});
    if(options.password||options.listed===false||options.spectate===false||!allow){
      await stands(watch,404);
      await stands({...other,action:'cheer',code,round:1,kind:'go'},404);
      assert.deepEqual((await stands(list)).rooms,[]);
      continue;
    }
    const {rooms}=await stands(list);
    assert.equal(rooms.length,1);
    assert.deepEqual(Object.keys(rooms[0]).sort(),['aname','ascore','bname','bscore','code','round','title']);
    const countdown=await stands(watch);
    assert(countdown.start>countdown.now);
    assert.equal(countdown.a.tick,0);
    db.prepare('UPDATE rooms SET seed=86,start=? WHERE code=?').run(Date.now()-6000,code);
    const game=await call({...host,code,action:'sync',moves:'rrrruuuull'});
    const state=await stands(watch);
    assert.equal(state.a.tick,10);
    assert.equal(state.a.score,game.a.score);
    assert.equal(state.a.score,6);
    assert.equal(state.a.cells[0],4*15+9);
    assert.equal(state.b.tick,0);
    assert.equal(state.bonus,null);
    assert.deepEqual(Object.keys(state).sort(),['a','b','bonus','cheers','code','now','round','start','title']);
    assert.deepEqual(Object.keys(state.a).sort(),['cells','dir','done','food','name','score','tick']);
    db.prepare('UPDATE rooms SET atime=0,btime=0,start=0 WHERE code=?').run(code);
    assert.deepEqual((await stands(list)).rooms,[]);
    await stands(watch,404);
  }
});

test('spectator presets are anonymous, rate-limited across concurrent sends, and reset on rematch',async t=>{
  const {db,call,stands,race}=await setup(t);
  const {code}=await call({...lobbyRequest,spectate:true});
  await call({...guest,action:'join',code,spectate:true});
  for(const player of [host,guest])await call({...player,code,action:'ready',round:1,ready:true});
  const cheer={action:'cheer',code,round:1,key:other.key,kind:'flower'};
  await stands({...cheer,kind:'arbitrary user text'},400);
  await stands({...cheer,key:guest.key},403);
  await stands({...cheer,round:2},404);
  const {cheers}=await stands(cheer);
  assert.equal(cheers.length,1);
  assert.deepEqual(Object.keys(cheers[0]).sort(),['at','kind']);
  assert.equal(cheers[0].kind,'flower');
  assert.equal((await stands(cheer,429)).error,'slow');
  for(const player of [host,guest]){
    const r=await call({...player,action:'sync',code});
    assert.deepEqual(r.cheers,cheers);
  }
  const shift=ms=>db.prepare("UPDATE rooms SET cheers=json_set(cheers,'$[0].at',?)").run(Date.now()-ms);
  shift(1500);
  await stands(cheer,429);
  shift(7000);
  assert.deepEqual((await stands({action:'watch',code})).cheers,[]);
  race();
  const results=await Promise.all([stands({...cheer,kind:'go'},null),stands({...cheer,key:'d'.repeat(64)},null)]);
  assert.deepEqual(results.sort(),[200,429]);
  assert.equal((await stands({action:'watch',code})).cheers.length,1);
  db.prepare('UPDATE rooms SET start=?').run(Date.now()-9000);
  for(const player of [host,guest])await call({...player,action:'sync',moves:'rrrrrrrr',code});
  assert.equal((await stands({action:'watch',code})).a.done,true);
  assert.deepEqual((await stands({action:'list'})).rooms,[]);
  await stands(cheer,404);
  for(const player of [host,guest])await call({...player,action:'rematch',code,round:1,ready:true});
  const next=await stands({action:'watch',code});
  assert.equal(next.round,2);
  assert.equal(next.a.tick,0);
  assert.deepEqual(next.cheers,[]);
  await stands(cheer,404);
  await stands({action:'watch',code:code+':1'},400);
});

test('room-only achievement names are opt-in, whitelisted and editable only by the owning seat',async t=>{
  const {call}=await setup(t);
  const badges=['医保局重点关注对象','学历通胀','极简主义大师','学术近亲繁殖','消费主义批判','连续创业者','猎榜人'];
  for(const badge of ['非官方称号',123,null,'<b>']){
    assert.equal((await call({...lobbyRequest,badge},400)).error,'badge');
  }
  const {code,a}=await call({...lobbyRequest,listed:false});
  assert.equal(a.badge,undefined);
  const joined=await call({...guest,action:'join',code,badge:badges[0]});
  assert.equal(joined.b.badge,badges[0]);
  assert.equal((await call({...guest,action:'join',code})).b.badge,badges[0]);
  await call({...other,action:'badge',code,badge:badges[1]},403);
  for(const badge of badges) {
    const changed=await call({...host,action:'badge',side:'b',code,badge});
    assert.equal(changed.a.badge,badge);
    assert.equal(changed.b.badge,badges[0]);
  }
  assert.equal((await call({...guest,action:'badge',code,badge:''})).b.badge,undefined);
  assert.equal((await call({...host,action:'join',code,badge:''})).a.badge,undefined);
  const r=await call({...host,action:'create',mode:'async',badge:'猎榜人'});
  await call({...host,action:'sync',code:r.code,moves:'rrrrrrrr'});
  const replay=await call({...guest,action:'join',code:r.code,badge:'学历通胀'});
  assert.equal(replay.a.badge,'猎榜人');
  assert.equal(replay.b.badge,'学历通胀');
});

test('joining the same room with a changed ID keeps both seats and the custom room title',async t=>{
  const {call}=await setup(t);
  const {code}=await call({...lobbyRequest,listed:false,title:'好朋友'});
  await call({...guest,action:'join',code});
  const renamed=await call({...host,action:'join',name:'新房主',code});
  assert.equal(renamed.a.name,'新房主');
  assert.equal(renamed.title,'好朋友');
  assert.equal(renamed.b.name,guest.name);
  assert.equal((await call({...guest,action:'join',name:'新同学',code})).b.name,'新同学');
  await call({...guest,action:'join',name:'???',code},400);
});
test('leaving the live lobby clears both votes, releases the guest, keeps locked rooms locked',async t=>{
  const {call}=await setup(t);
  const password='goodpassword';
  const {code}=await call({...lobbyRequest,password});
  const vote=player=>({...player,action:'ready',round:1,code,ready:true});
  const leave=player=>({...player,action:'leave',round:1,code});
  await call(vote(host));
  await call({...guest,action:'join',code,password,badge:'猎榜人'});
  await call(leave(other),403);
  await call(leave(guest));
  const vacant=await call({...host,action:'sync',code});
  assert.equal(vacant.a.ready,false);
  assert.equal(vacant.b,null);
  assert.equal((await call(listRequest)).rooms[0].code,code);
  await call({...other,action:'join',code},403);
  const admitted=await call({...other,action:'join',code,password});
  assert.equal(admitted.b.name,other.name);
  assert.equal(admitted.b.badge,undefined);
  assert.equal(admitted.b.ready,false);
  await call(leave(guest),403);
  await call(vote(other));
  await call(vote(host));
  await call(leave(other),409);
  assert.equal((await call({...host,action:'sync',code})).b.name,other.name);
});

test('a 181 second pause can resume and both players receive one verdict',async t=>{
  const {call,db}=await setup(t);
  const {code}=await call(lobbyRequest);
  await call({...guest,action:'join',code});
  for(const p of [host,guest])await call({...p,action:'ready',code,round:1,ready:true});
  db.prepare('UPDATE rooms SET start=?,atime=?,btime=?').run(...[200000,200000,181000].map(ms=>Date.now()-ms));
  const waiting=await call({...host,action:'sync',code,moves:'rrrrrrrr'});
  assert(waiting.b.deadline>waiting.now);
  const still=await call({...host,action:'sync',code});
  assert(!still.b.done);
  const ended=await call({...guest,action:'sync',code,moves:'rrrrrrrr'});
  assert.equal(ended.b.score,1);
  const result=await call({...host,action:'sync',code});
  assert.deepEqual(ended.ratings,result.ratings);
  assert.equal(ended.ratings.a.delta,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM elo_matches').get().n,1);
});

test('resignation never awards the leader a win or accepts stale votes and cannot change a finished replay',async t=>{
  const {call,db,race}=await setup(t);
  const {code}=await call(lobbyRequest);
  const resign={...guest,code,action:'resign',round:1};
  await call({...guest,action:'join',code});
  await call(resign,400);
  for(const p of [host,guest])await call({...p,action:'ready',code,round:1,ready:true});
  db.prepare('UPDATE rooms SET start=?').run(Date.now()-10000);
  await call({...guest,action:'sync',code,moves:'rrrr'});
  await call({...host,action:'sync',code,moves:'uuuuuuuuu'});
  await call({...resign,key:other.key},403);
  await call({...resign,round:2},400);
  race();
  const [a,b]=await Promise.all([call(resign),call(resign)]);
  assert.equal(a.b.forfeit,'resign');
  assert.equal(a.b.score,1);
  assert.equal(a.a.score,0);
  assert.equal(a.ratings.a.delta,16);
  assert.deepEqual(a.ratings,b.ratings);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM elo_matches').get().n,1);
  await call({...guest,action:'sync',code,moves:'rrrrrrrr'},422);
  for(const p of [host,guest])await call({...p,action:'rematch',code,round:1,ready:true});
  await call(resign,400);
  assert.equal((await call({...host,action:'sync',code})).round,2);
  const otherRoom=await call({...host,action:'create',mode:'async'});
  await call({...resign,key:host.key,code:otherRoom.code},400);
});

test('timeout settles once, preserves the losing seat and accepts one verified late replay even after rematch',async t=>{
  for(const rematch of [false,true]){
    const {call,db,race,binding}=await setup(t);
    const {code}=await call(lobbyRequest);
    await call({...guest,action:'join',code});
    for(const p of [host,guest])await call({...p,action:'ready',code,round:1,ready:true});
    db.prepare('UPDATE rooms SET seed=86,start=?').run(Date.now()-12000);
    await call({...guest,action:'sync',code,moves:'rrrruuuu'});
    await call({...host,action:'sync',code,moves:'rrrrrrrr'});
    db.prepare('UPDATE rooms SET start=?,btime=?').run(Date.now()-245000,Date.now()-241000);
    race();
    const [a,b]=await Promise.all([host,guest].map(p=>call({...p,action:'sync',code})));
    assert.equal(a.b.forfeit,'timeout');
    assert.equal(a.ratings.a.delta,16);
    assert.deepEqual(b.ratings,a.ratings);
    if(rematch)for(const p of [host,guest])await call({...p,action:'rematch',code,round:1,ready:true});
    const late={...guest,code,action:'sync',round:1,moves:'rrrruuuu'+'l'.repeat(12)};
    await call({...late,moves:'rrrrrrrr'},422);
    await call({...late,moves:'rrrruuuul'},422);
    await call({...late,key:other.key},403);
    race();
    const [x,y]=await Promise.all([call(late),call(late)]);
    assert.deepEqual(x.b,y.b);
    assert.equal(x.b.forfeit,'timeout');
    assert.equal(x.b.score,6);
    assert.equal(x.claims[0],'b');
    assert.equal(x.b.moves,late.moves);
    assert.deepEqual(x.ratings,a.ratings);
    for(const schema of ['schema','add-works','add-studio']){
      db.exec(readFileSync(require.resolve('../leaderboard/'+schema+'.sql'),'utf8'));
    }
    const {scores}=await import('../leaderboard/scores.mjs');
    const send=await scores(new Request('https://game.example/api/scores',{method:'POST',
      body:JSON.stringify({action:'submit',name:'补交',key:'e'.repeat(64),roomKey:guest.key,publishDrawing:true,
        game:{cols:15,rows:17,rules:1,moves:x.b.moves,bonusCount:1,score:6,seed:x.seed,race:{code,round:1,side:'b'}}})}),
      binding,Game);
    assert.equal(send.status,200);
    assert.equal((await send.json()).mine.score,6);
    await call({...late,moves:'rrrruuuuu'+'u'.repeat(4)},422);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM elo_matches').get().n,1);
    if(rematch){
      const next=await call({...host,action:'sync',code});
      assert.equal(next.round,2);
      assert.equal(next.b.moves,'');
      assert.equal(next.b.score,0);
      assert.deepEqual(next.claims,{});
    }
  }
});
