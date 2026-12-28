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
      return {bind(...args) {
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
          all() {return {results:stmt.all(...args)};},
        };
      }};
    },
    batch(stmts) {return stmts.map(s=>s.all());},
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
    if (status===200) {
      assert.deepEqual(Object.keys(room).sort(),['a','b','claims','code','expires','mode','now','seed','side','start']);
      for (const p of [room.a,room.b].filter(Boolean)) {
        assert.deepEqual(Object.keys(p).sort(),['done','moves','name','score','time']);
        assert.equal(typeof p.done,'boolean');
      }
    }
    return room;
  }
  return {db,request,call,race};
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
