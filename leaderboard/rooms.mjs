// Two-player challenges. Room credentials are independent of the public leaderboard.
import {standings} from './elo.mjs';
import {makeAccess,checkAccess} from './room-access.mjs';

const site = 'https://thegllrf.github.io';
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const directions = {u:'up', r:'right', d:'down', l:'left'};
const maxBytes = 32768;
const onlineFor = 15000;
const heartbeatEvery = 5000;
// Real-time only. The clock is the last accepted move (or the common start),
// not the last poll. An abandoned tab must not keep a finished player waiting.
const idleLimit = 240000;
// A timeout can still receive one verified terminal replay for the global
// board. Retain the forfeit in the room, even after archival and late upload.
const resigned = 2, timedOut = 3, lateFinish = 4;
const deadline = (row,p) => Math.max(row.start,row[p+'time']) + idleLimit;
// Cosmetic, self-reported local achievements. Never award Elo from these names.
export const badges=['','医保局重点关注对象','学历通胀','极简主义大师','学术近亲繁殖','消费主义批判','连续创业者','猎榜人','校园绕圈冠军','香蜜湖漂流家','前首席改稿师','学历垂直起飞','五道口单王','医保夜行侠','天使打赏人','七日传奇校友'];

export async function parse(request,limit=maxBytes) {
  if (!request.body || Number(request.headers.get('content-length')) > limit) return null;
  const stream = request.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let size = 0, body = '';
  while (true) {
    const {done,value} = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await stream.cancel(); return null; }
    body += decoder.decode(value,{stream:true});
  }
  return JSON.parse(body + decoder.decode());
}

export async function identity(key) {
  const bytes = new TextEncoder().encode('snake-room:' + key);
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

// Persist only a board snapshot for viewers. The room's existing verified replay
// supplies it without running a second simulation on each spectator poll.
export function snapshot(game) {
  return {cells:game.snake.map(p=>p.y*game.cols+p.x),food:game.food,dir:game.dir,
    tick:game.moves.length-(game.state==='over'?1:0)};
}

export function publicCheers(row,now) {
  return JSON.parse(row.cheers).filter(e=>e.at>now-6000).map(({kind,at})=>({kind,at}));
}

function replay(Game,{mode,seed,watchable},moves) {
  const live = mode==='live';
  const game = new Game(15,17,seed,live ? 1 : 2);
  const hits = new Set();
  game.start();
  for (const move of moves) {
    const dir = directions[move];
    if (game.state !== 'playing' || (game.dir !== dir && !game.turn(dir))) return null;
    const target = live && Game.raceTarget(seed,game.moves.length);
    const result = game.step();
    const head = game.snake[0];
    if (target && result!=='over' && head.x===target.x && head.y===target.y) hits.add(target.wave);
  }
  return {score:game.score,hits,done:Number(game.state === 'over' || game.state === 'won'),
    view:watchable?JSON.stringify(snapshot(game)):''};
}

const readyCutoff = (mode,now) => mode==='live' ? now-120000 : 0;

function publicRoom(row,side) {
  const now=Date.now(), cutoff=readyCutoff(row.mode,now);
  const player = p => ({
    name:row[p+'name'],moves:row[p+'moves'],score:row[p+'score'],
    ...(row[p+'title']?{badge:row[p+'title']}:{}),
    ...(row[p+'done']>1?{forfeit:row[p+'done']===resigned?'resign':'timeout'}:{}),
    ...(row.mode==='live'&&row.start&&!row[p+'done']&&(row.adone||row.bdone)?{deadline:deadline(row,p)}:{}),
    done:Boolean(row[p+'done']),time:row[p+'time'],ready:row[p+'ready']>cutoff,
  });
  const {code,mode,seed,expires,start,round} = row;
  return {code:code.slice(0,8),mode,seed,expires,start,round,now,side,claims:JSON.parse(row.claims),
    lobby:Boolean(row.lobby),listed:Boolean(row.listed),
    ...(row.watchable ? {watchable:true,cheers:publicCheers(row,now)} : {}),
    title:row.title || row.aname+'的房间',locked:Boolean(row.pass),
    a:player('a'),b:row.bkey ? player('b') : null};
}

// D1 executes the batch as one transaction. The second vote observes the first
// even when both clients read an empty pair of votes before either write.
async function voteReady(db,row,side,ready,initial) {
  const {code,round,mode}=row,now=Date.now(),cutoff=readyCutoff(mode,now);
  const allowed=' WHERE code=? AND round=? AND expires>? AND '+side+'key=? AND '+
    (initial?"mode='live' AND lobby=1 AND round=1 AND start IS NULL":'adone>0 AND bdone>0');
  const args=[code,round,now,row[side+'key']];
  const vote=side+'ready';
  const statements=[db.prepare('UPDATE rooms SET '+vote+'=?'+allowed+
    (ready?' AND '+vote+'<=?':'')).bind(ready?now:0,...args,...(ready?[cutoff]:[]))];
  const both=allowed+' AND bkey IS NOT NULL AND aready>? AND bready>?';
  if (ready && initial) {
    statements.push(db.prepare('UPDATE rooms SET start=?,aready=0,bready=0'+both)
      .bind(now+4500,...args,cutoff,cutoff));
  } else if (ready) {
    const columns='mode,seed,expires,start,akey,bkey,aname,bname,amoves,bmoves,'+
      'ascore,bscore,adone,bdone,atime,btime,claims,round,aready,bready,lobby,listed,seen,title,pass,misses,locktime';
    const random=crypto.getRandomValues(new Uint32Array(1))[0];
    const seed=random===row.seed ? (random+1)>>>0 : random;
    statements.push(
      db.prepare('INSERT INTO rooms(code,'+columns+") SELECT code||':'||round,"+columns+
        ' FROM rooms'+both).bind(...args,cutoff,cutoff),
      db.prepare('UPDATE rooms SET round=round+1,seed=?,start=?,atime=?,btime=?,'+
        "amoves='',bmoves='',ascore=0,bscore=0,adone=0,bdone=0,claims='{}',aready=0,bready=0,"+
        "aview='',bview='',cheers='[]'"+
        both).bind(seed,mode==='live'?now+4500:null,now,now,...args,cutoff,cutoff)
    );
  }
  statements.push(db.prepare('SELECT * FROM rooms WHERE code=? AND expires>? AND '+side+'key=?')
    .bind(code,now,row[side+'key']));
  const result=await db.batch(statements);
  return result.at(-1).results[0];
}

async function create(db,mode,player,name,lobby,listed,access,watchable,badge) {
  const now = Date.now(), expires = now + (mode === 'live' ? 2 : 168) * 3600000;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  // Amortize bounded cleanup on creation. Never sweep the table for each poll.
  const cleanup = db.prepare('DELETE FROM rooms WHERE code IN '+
    '(SELECT code FROM rooms WHERE expires<=? ORDER BY expires LIMIT 16)').bind(now);
  const withdraw = listed && db.prepare(
    'UPDATE rooms SET listed=0,aready=0,watchable=0 WHERE akey=? AND listed=1 AND bkey IS NULL'
  ).bind(player);
  for (let attempt=0; attempt<3; attempt++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n & 31]).join('');
    const insert = db.prepare(
      'INSERT INTO rooms(code,mode,seed,expires,akey,aname,atime,lobby,listed,seen,title,pass,watchable,atitle) '+
      'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) '+
      'ON CONFLICT(code) DO NOTHING RETURNING *'
    ).bind(code,mode,seed,expires,player,name,now,Number(lobby),Number(listed),lobby?now:0,access.title,access.pass,Number(watchable),badge);
    const result = (await db.batch(withdraw?[cleanup,withdraw,insert]:[cleanup,insert])).at(-1);
    if (result.results.length) return result.results[0];
  }
  return null;
}

export async function rooms(request,db,Game) {
  const headers = {
    'Cache-Control':'no-store', 'Vary':'Origin', 'X-Content-Type-Options':'nosniff',
    'Access-Control-Allow-Origin':site, 'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type',
  };
  const send = (obj,status=200) => Response.json(obj,{status,headers});
  async function sendRoom(row,side) {
    const result=publicRoom(row,side);
    if (row.mode==='live' && (row.start===null || (row.adone && row.bdone))) {
      // Ratings are optional. A temporary failure must not interrupt a game.
      try {result.ratings=await standings(db,row);} catch {}
    }
    return send(result);
  }
  const fail = (error,status=400) => send({error},status);
  const origin = request.headers.get('origin');
  if (origin && origin !== site && origin !== new URL(request.url).origin) return fail('origin',403);
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (request.method !== 'POST') return fail('method',405);

  const data = await parse(request).catch(()=>null);
  if (!data || typeof data.key !== 'string' || !/^[a-f0-9]{64}$/.test(data.key)) return fail('invalid');
  const {action,mode,key,moves,round=1,ready,lobby=false,listed=false,badge=''} = data;
  const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
  const name = typeof data.name === 'string' ? data.name.normalize('NFKC').trim() : '';
  const validName = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·.-]{0,11}$/u.test(name);
  if (!['create','list','join','sync','ready','rematch','unlist','badge','leave','resign'].includes(action)) return fail('invalid');
  if ((action==='leave'||action==='resign') && (data.round===undefined||moves!==undefined)) return fail('invalid');
  if (!badges.includes(badge)) return fail('badge');
  if (!Number.isSafeInteger(round) || round<1) return fail('invalid');
  if ((action==='rematch' || action==='ready') && (data.round===undefined || typeof ready!=='boolean' || moves!==undefined))
    return fail('invalid');
  if (action === 'create') {
    if (!['live','async'].includes(mode)) return fail('invalid');
    if (typeof lobby!=='boolean' || typeof listed!=='boolean' || (lobby && mode!=='live') || (listed && !lobby))
      return fail('invalid');
    if (!validName) return fail('name');
  } else if (action!=='list' && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return fail('invalid');
  if (moves !== undefined && (typeof moves !== 'string' || moves.length>30000 || /[^urdl]/.test(moves)))
    return fail('replay',422);
  if (action !== 'sync' && moves) return fail('invalid');

  try {
    const player = await identity(key);
    if (action==='list') {
      const now=Date.now();
      const {results}=await db.prepare(
        "SELECT code,aname AS name,akey=? AS own,title,pass<>'' AS locked FROM rooms WHERE mode='live' "+
        'AND lobby=1 AND listed=1 AND bkey IS NULL AND expires>? AND seen>? ORDER BY seen DESC,code LIMIT 20'
      ).bind(player,now,now-onlineFor).all();
      return send({rooms:results.map(({code,name,own,title,locked})=>({
        code,name,own:Boolean(own),title:title || name+'的房间',locked:Boolean(locked)
      }))});
    }
    if (action === 'create') {
      const access=await makeAccess(data,name);
      if (access.error) return fail(access.error);
      const watchable=data.spectate===true && lobby && listed && !access.pass;
      const row = await create(db,mode,player,name,lobby,listed,access,watchable,badge);
      return row ? sendRoom(row,'a') : fail('unavailable',503);
    }

    const read = () => db.prepare('SELECT * FROM rooms WHERE code=? AND expires>?')
      .bind(code,Date.now()).first();
    let row = await read();
    if (!row) return fail('missing',404);
    const side = row.akey===player ? 'a' : row.bkey===player ? 'b' : null;
    if (side && action==='join' && data.name!==undefined && name!==row[side+'name']) {
      if (!validName) return fail('name');
      // Joining with the same credential updates only the caller's own seat.
      // Keep a custom room name when the host changes their ID.
      row=await db.prepare('UPDATE rooms SET '+side+'name=?'+
        (side==='a'?",title=CASE WHEN title=aname||'的房间' THEN ? ELSE title END":'')+
        ' WHERE code=? AND expires=? AND expires>? AND '+side+'key=? RETURNING *')
        .bind(name,...(side==='a'?[name+'的房间']:[]),code,row.expires,Date.now(),player).first();
      if(!row)return fail('missing',404);
    }
    if(side && (action==='badge' || (action==='join' && data.badge!==undefined)) && row[side+'title']!==badge){
      row=await db.prepare('UPDATE rooms SET '+side+'title=? WHERE code=? AND expires=? AND expires>? AND '+
        side+'key=? RETURNING *').bind(badge,code,row.expires,Date.now(),player).first();
      if(!row)return fail('missing',404);
    }
    if (side && row.mode==='live' && row.start && row.bkey && Boolean(row.adone)!==Boolean(row.bdone)) {
      // A waiting player, a reconnect or a final upload can observe the deadline.
      // Compare the latest timestamp in SQL so a racing move resets the clock.
      const idle=row.adone?'b':'a',now=Date.now();
      if (now>=deadline(row,idle)){
        row=await db.prepare('UPDATE rooms SET '+idle+'done=?, '+idle+'time=? '+
          'WHERE code=? AND expires>? AND round=? AND '+idle+'done=0 AND max(start,'+
          idle+'time)<=? AND '+side+'key=? RETURNING *')
          .bind(timedOut,now,code,now,row.round,now-idleLimit,player).first() || await read();
        if(!row||row[side+'key']!==player)return fail('missing',404);
      }
    }
    if (action === 'join') {
      if (side) return sendRoom(row,side);
      if (row.bkey) return fail('full',409);
      if (row.mode==='async' && !row.adone) return fail('waiting',409);
      if (!validName) return fail('name');
      if ((listed && !row.listed) || (row.listed && row.seen<=Date.now()-onlineFor)) return fail('offline',409);
      const denied=await checkAccess(db,row,data.password);
      if (denied) return fail(denied,denied==='locked'?429:403);
      const now = Date.now();
      const joined = await db.prepare(
        'UPDATE rooms SET bkey=?,bname=?,btime=?,start=?,watchable=watchable*?,btitle=? '+
        'WHERE code=? AND expires>? AND expires=? AND akey=? AND pass=? AND bkey IS NULL '+
        'AND listed=? AND (listed=0 OR seen>?) RETURNING *'
      ).bind(player,name,now,row.mode==='live' && !row.lobby ? now+4500 : null,
        Number(data.spectate===true),badge,code,now,row.expires,row.akey,row.pass,row.listed,now-onlineFor).first();
      if (joined) return sendRoom(joined,'b');
      // Two guests may have read the same vacant seat, including a retried join.
      row = await read();
      if (!row) return fail('missing',404);
      if (!row.bkey) return fail('offline',409);
      return row.bkey===player ? sendRoom(row,'b') : fail('full',409);
    }

    if (!side) return fail('invalid',403);
    if (action==='leave'){
      if (row.mode!=='live'||!row.lobby||round!==1||row.round!==round||row.start!==null) return fail('started',409);
      // A guest releases their seat. A host keeps their room code, but stops
      // advertising the room. Explicit exit cancels both ready votes.
      const changes=side==='a'?'listed=0,seen=0,watchable=0':"bkey=NULL,bname=NULL,btime=0,btitle=''";
      const result=await db.prepare('UPDATE rooms SET aready=0,bready=0,'+changes+
        ' WHERE code=? AND round=1 AND start IS NULL AND expires>? AND '+side+'key=? AND '+
        side+'time=? RETURNING code').bind(code,Date.now(),player,row[side+'time']).first();
      return result?send({left:true}):fail('started',409);
    }
    if (action==='resign'){
      if(row.mode!=='live'||!row.start||!row.bkey||round!==row.round)return fail('invalid');
      if (!row[side+'done']){
        const now=Date.now();
        row=await db.prepare('UPDATE rooms SET '+side+'done=?, '+side+'time=? '+
          'WHERE code=? AND expires>? AND round=? AND '+side+'key=? AND '+side+'done=0 RETURNING *')
          .bind(resigned,now,code,now,round,player).first() || await read();
        if(!row||row.round!==round||row[side+'key']!==player)return fail('missing',404);
      }
      return sendRoom(row,side);
    }
    if (action==='badge') return sendRoom(row,side);
    if (action==='unlist') {
      if (side!=='a') return fail('invalid',403);
      if (row.bkey) return fail('full',409);
      if (!row.listed) return sendRoom(row,side);
      const removed=await db.prepare(
        'UPDATE rooms SET listed=0,aready=0,watchable=0 WHERE code=? AND akey=? AND bkey IS NULL AND expires>? RETURNING *'
      ).bind(code,player,Date.now()).first();
      return removed ? sendRoom(removed,side) : fail('full',409);
    }
    if (action==='rematch' || action==='ready') {
      if (round<row.round) return sendRoom(row,side);
      if (round>row.round) return fail('invalid');
      const initial=action==='ready';
      if (initial) {
        if (!row.lobby || row.mode!=='live') return fail('invalid');
        if (row.start!==null) return sendRoom(row,side);
      } else if (!row.adone || !row.bdone) return fail('waiting',409);
      const latest=await voteReady(db,row,side,ready,initial);
      return latest ? sendRoom(latest,side) : fail('missing',404);
    }
    if (moves===undefined) {
      const now=Date.now();
      if (side==='a' && row.lobby && !row.bkey && row.seen<=now-heartbeatEvery) {
        row=await db.prepare('UPDATE rooms SET seen=? WHERE code=? AND akey=? AND expires>? '+
          'AND bkey IS NULL AND seen<=? RETURNING *').bind(now,code,player,now,now-heartbeatEvery).first()
          || await read();
        if (!row || row.akey!==player) return fail('missing',404);
      }
      return sendRoom(row,side);
    }
    async function finishLate(old){
      const previous=old[side+'moves'];
      if (old.mode!=='live'||old[side+'done']!==timedOut||!moves.startsWith(previous))return fail('replay',422);
      if(moves.length>Math.floor((Date.now()-old.start)/180)+2)return fail('early',409);
      const game=replay(Game,old,moves);
      if(!game?.done)return fail('replay',422);
      const claims=JSON.parse(old.claims);
      for(const wave of game.hits)claims[wave]??=side;
      const score=game.score+Object.values(claims).filter(p=>p===side).length*5;
      const result=await db.prepare('UPDATE rooms SET '+side+'done=?, '+side+'moves=?, '+side+
        'score=?,claims=?, '+side+'view=? WHERE code=? AND round=? AND expires>? AND '+side+
        'key=? AND '+side+'done=? AND '+side+'moves=? AND claims=? RETURNING *')
        .bind(lateFinish,moves,score,JSON.stringify(claims),game.view,old.code,round,Date.now(),player,
          timedOut,previous,old.claims).first();
      if(result)return sendRoom(result,side);
      // The other submission won, or a rematch just moved this row to the archive.
      const latest=await db.prepare('SELECT * FROM rooms WHERE code IN (?,?) AND round=? AND expires>? AND '+
        side+'key=?').bind(code,code+':'+round,round,Date.now(),player).first();
      if(latest?.[side+'moves']===moves)return sendRoom(latest,side);
      if(latest?.code===code+':'+round&&latest.code!==old.code&&latest[side+'done']===timedOut)return finishLate(latest);
      return fail('replay',422);
    }
    // Legacy clients send moves without a round. They can only confirm round one.
    async function archived() {
      if (round>row.round) return fail('replay',422);
      const old=await db.prepare('SELECT * FROM rooms WHERE code=? AND round=? AND expires>? AND '+
        side+'key=?').bind(code+':'+round,round,Date.now(),player).first();
      if(!old)return fail('replay',422);
      return old[side+'moves']===moves ? sendRoom(old,side) : finishLate(old);
    }
    if (round!==row.round) return await archived();
    if (moves===row[side+'moves']) return sendRoom(row,side);
    if (row.mode==='async' && side==='b' && !row.adone) return fail('waiting',409);
    if (row.mode==='live') {
      if (!row.start) return fail('waiting',409);
      const elapsed = Date.now()-row.start;
      if (elapsed<0 || moves.length>Math.floor(elapsed/180)+2) return fail('early',409);
    }
    if (row[side+'done']===timedOut)return finishLate(row);
    if (row[side+'done'] || !moves.startsWith(row[side+'moves'])) return fail('replay',422);
    const game = replay(Game,row,moves);
    if (!game) return fail('replay',422);

    // Both boards share each target. Only the first accepted hit claims it.
    // A losing concurrent write merges the latest claims and recomputes points
    // from the verified contacts; targets have no effect on the movement path.
    for (let attempt=0; attempt<3; attempt++) {
      const previous = row[side+'moves'];
      if (moves===previous) return sendRoom(row,side);
      if (row[side+'done']===timedOut)return finishLate(row);
      if (row[side+'done'] || !moves.startsWith(previous)) return fail('replay',422);
      const claims = JSON.parse(row.claims);
      for (const wave of game.hits) claims[wave] ??= side;
      const score = game.score + Object.values(claims).filter(owner=>owner===side).length * 5;
      const now = Date.now();
      const saved = await db.prepare(
        'UPDATE rooms SET '+side+'moves=?, '+side+'score=?, '+side+'done=?, '+side+'time=?, claims=?, '+side+'view=? '+
        'WHERE code=? AND round=? AND expires>? AND '+side+'key=? AND '+side+'done=0 AND '+side+'moves=? AND claims=? RETURNING *'
      ).bind(moves,score,game.done,now,JSON.stringify(claims),game.view,code,round,now,player,previous,row.claims).first();
      if (saved) return sendRoom(saved,side);
      row = await read();
      if (!row) return fail('missing',404);
      if (row[side+'key']!==player) return fail('invalid',403);
      if (round!==row.round) return await archived();
    }
    return fail('unavailable',503);
  } catch {
    return fail('unavailable',503);
  }
}
