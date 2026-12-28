// Fetch handler shared by the hosted scoreboard and local SQLite tests.
import {identity,badges} from './rooms.mjs';

const site = 'https://thegllrf.github.io';
const encoder = new TextEncoder();
export async function fingerprint(data) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(data));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export async function parse(request) {
  if (!request.body || Number(request.headers.get('content-length')) > 32768) return null;
  let size = 0, body = '';
  const decoder = new TextDecoder('utf-8', {fatal:true});
  const stream = request.body.getReader();
  while (true) {
    const {done, value} = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32768) { await stream.cancel(); return null; }
    body += decoder.decode(value, {stream:true});
  }
  return JSON.parse(body + decoder.decode());
}

async function verifiedRace(db,Game,game,key) {
  const {cols,rows,rules,seed,moves,score,bonusCount,race} = game;
  const {code,side,round=1} = race ?? {};
  if(!Number.isSafeInteger(round)||round<1)return null;
  if (cols!==15 || rows!==17 || ![1,2].includes(rules) || !Number.isInteger(seed) ||
      typeof moves!=='string' || !Number.isInteger(score) || !Number.isInteger(bonusCount) ||
      typeof code!=='string' || !/^[A-HJ-NP-Z2-9]{8}$/.test(code) ||
      (side!=='a' && side!=='b') || typeof key!=='string' || !/^[a-f0-9]{64}$/.test(key)) return null;
  const owner = await identity(key);
  const now = Date.now();
  if (rules===2) {
    const [row] = await db.batch([db.prepare(
      "SELECT code FROM rooms WHERE code IN (?,?) AND round=? AND mode='async' AND expires>? AND seed=? AND "+
      side+"key=? AND "+side+"done=1 AND "+side+"moves=? AND "+side+"score=?"
    ).bind(code,code+':'+round,round,now,seed,owner,moves,score)]);
    return row.results.length ? Game.verifiedGame(game) : null;
  }
  const [result] = await db.batch([db.prepare(
    "SELECT claims FROM rooms WHERE code IN (?,?) AND round=? AND mode='live' AND start<=? AND expires>? "+
    "AND bkey IS NOT NULL AND seed=? AND "+side+"key=? AND "+side+"done IN (1,4) "+
    "AND "+side+"moves=? AND "+side+"score=?"
  ).bind(code,code+':'+round,round,now,now,seed,owner,moves,score)]);
  if (!result.results.length) return null;
  const claims = JSON.parse(result.results[0].claims);
  const won = Object.values(claims).filter(s=>s===side).length;
  if (won!==bonusCount) return null;
  // Shared rewards never change the snake's length or the food sequence.
  const finished = Game.verifiedGame({cols,rows,rules,seed,moves,score:score-5*won});
  if (!finished) return null;
  const path = finished.trace(), hits = new Set();
  for (let i=1;i<path.length;i++) {
    const target = Game.raceTarget(seed,i-1);
    if (!target || path[i].x!==target.x || path[i].y!==target.y) continue;
    const winner = claims[target.wave];
    if (winner!=='a' && winner!=='b') return null;
    if (winner===side) hits.add(target.wave);
  }
  return hits.size===won ? finished : null;
}

export async function scores(request, db, Game) {
  const origin = request.headers.get('origin');
  const headers = {
    'Cache-Control':'no-store', 'Vary':'Origin', 'X-Content-Type-Options':'nosniff',
    'Access-Control-Allow-Origin': site, 'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type',
  };
  const send = (obj,status=200) => Response.json(obj,{status,headers});
  const fail = (error,status=400) => send({error}, status);
  if (origin && origin !== site && origin !== new URL(request.url).origin) return fail('origin',403);
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (!['GET','POST'].includes(request.method)) return fail('method',405);

  const workId = new URL(request.url).searchParams.get('work');
  if (workId !== null) {
    if (request.method !== 'GET' || !/^[a-f0-9-]{36}$/.test(workId)) return fail('invalid');
    try {
      const [query] = await db.batch([db.prepare(
        'SELECT name,score,drawing,1+(SELECT COUNT(*) FROM scores WHERE score>s.score) AS rank '+
        'FROM scores s WHERE work_id=?'
      ).bind(workId)]);
      const record = query.results[0];
      if (!record?.drawing) return fail('missing',404);
      const {drawing,...stats} = record;
      return send({...stats,...JSON.parse(drawing)});
    } catch { return fail('unavailable',503); }
  }

  const statements = [];
  let player = '', action = 'list';
  if (request.method === 'POST') {
    const data = await parse(request).catch(()=>null);
    if (!data || !['me','submit','remove','badge','rename'].includes(data.action) ||
        typeof data.key !== 'string' || !/^[a-f0-9]{64}$/.test(data.key)) return fail('invalid');
    player = await fingerprint(data.key);
    action = data.action;
    const name = typeof data.name === 'string' ? data.name.normalize('NFKC').trim() : '';
    if ((action==='rename'||action==='submit')&&!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·.-]{0,11}$/u.test(name)) return fail('name');
    if (action === 'rename') {
      statements.push(db.prepare('UPDATE scores SET name=? WHERE player=?').bind(name,player));
    } else if (action === 'badge') {
      if(!badges.includes(data.badge))return fail('invalid');
      statements.push(db.prepare('UPDATE scores SET badge=? WHERE player=?').bind(data.badge,player));
    } else if (action === 'remove') {
      statements.push(db.prepare('DELETE FROM scores WHERE player=?').bind(player));
    } else if (action === 'submit') {
      const inRoom = data.game?.race!==undefined;
      // Chase replays belong to the daily board. Tail loss changes later collisions.
      if(data.game?.rules===3)return fail('replay',422);
      let finished;
      try {
        finished = inRoom ? await verifiedRace(db,Game,data.game,data.roomKey) : Game.verifiedGame(data.game);
      } catch { return fail('unavailable',503); }
      if (!finished || data.game.score < 1) return fail('replay',422);
      const {cols,rows,seed,moves,score,race,bonusCount} = data.game;
      // Identical paths are possible on two copies of the same multiplayer board.
      const run = await fingerprint(JSON.stringify(inRoom
        ? [cols,rows,seed,moves,race.code,race.side,...(race.round>1?[race.round]:[])] : [cols,rows,seed,moves]));
      // Older clients did not offer to publish a drawing. Keep their scores private
      // with respect to the route, and only derive linework from a verified game.
      const id = data.publishDrawing===true ? crypto.randomUUID() : null;
      const now=Date.now();
      const offset = Number.isInteger(data.utcOffset) && Math.abs(data.utcOffset)<=840 ? data.utcOffset : 0;
      const date = new Date(now-offset*60000).toISOString().slice(0,10);
      const drawing = id ? JSON.stringify({date,drawing:finished.drawing(),
        ...(inRoom ? {bonusCount} : finished.rules===2 ? {bonusCount:finished.bonusCount} : {})}) : null;
      statements.push(db.prepare(
        'INSERT INTO scores(player,name,score,run,achieved,work_id,drawing) VALUES(?,?,?,?,?,?,?) '+
        'ON CONFLICT(player) DO UPDATE SET name=excluded.name,score=excluded.score,'+
        'run=excluded.run,achieved=excluded.achieved,work_id=excluded.work_id,drawing=excluded.drawing,ghost=NULL '+
        'WHERE excluded.score>scores.score OR (excluded.score=scores.score AND '+
        'scores.work_id IS NULL AND excluded.work_id IS NOT NULL) '+
        'ON CONFLICT(run) DO NOTHING'
      ).bind(player,name,score,run,now,id,drawing));
      // Keep the best drawing and its timestamp when only the signature changes.
      if(data.rename===true)statements.push(db.prepare('UPDATE scores SET name=? WHERE player=? AND name<>?').bind(name,player,name));
    }
  }

  // A single transaction keeps the returned rank consistent with the visible rows.
  statements.push(
    db.prepare('SELECT COUNT(*) AS n FROM scores'),
    db.prepare('SELECT name,score,badge,work_id AS work,player=? AS me FROM scores ORDER BY score DESC,achieved,player LIMIT 50').bind(player),
    // Only the owner receives the replay identifier, never the public list.
    db.prepare('SELECT name,score,badge,work_id AS work,run AS runId,1+(SELECT COUNT(*) FROM scores WHERE score>s.score) AS rank FROM scores s WHERE player=?').bind(player)
  );
  try {
    const results = await db.batch(statements);
    const [total,top,own] = results.slice(-3);
    const mine = own.results[0] || null;
    if (action === 'submit' && !mine) return fail('duplicate',409);
    let rank = 0;
    const rows = top.results.map(({name,score,me,work,badge},i)=>{
      if (!i || score !== top.results[i-1].score) rank = i+1;
      return {rank,name,score,me:Boolean(me),work,badge};
    });
    return send({rows,total:total.results[0].n,mine,
      saved:action==='submit' && results[0].meta.changes>0});
  } catch {
    return fail('unavailable',503);
  }
}
