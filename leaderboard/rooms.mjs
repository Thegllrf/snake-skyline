// Two-player challenges. Room credentials are independent of the public leaderboard.
const site = 'https://thegllrf.github.io';
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const directions = {u:'up', r:'right', d:'down', l:'left'};
const maxBytes = 32768;

async function parse(request) {
  if (!request.body || Number(request.headers.get('content-length')) > maxBytes) return null;
  const stream = request.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let size = 0, body = '';
  while (true) {
    const {done,value} = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { await stream.cancel(); return null; }
    body += decoder.decode(value,{stream:true});
  }
  return JSON.parse(body + decoder.decode());
}

export async function identity(key) {
  const bytes = new TextEncoder().encode('snake-room:' + key);
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

function replay(Game,{mode,seed},moves) {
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
  return {score:game.score,hits,done:Number(game.state === 'over' || game.state === 'won')};
}

function publicRoom(row,side) {
  const player = p => ({
    name:row[p+'name'],moves:row[p+'moves'],score:row[p+'score'],
    done:Boolean(row[p+'done']),time:row[p+'time'],
  });
  const {code,mode,seed,expires,start} = row;
  return {code,mode,seed,expires,start,now:Date.now(),side,claims:JSON.parse(row.claims),
    a:player('a'),b:row.bkey ? player('b') : null};
}

async function create(db,mode,player,name) {
  const now = Date.now(), expires = now + (mode === 'live' ? 2 : 168) * 3600000;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  // Amortize bounded cleanup on creation. Never sweep the table for each poll.
  const cleanup = db.prepare('DELETE FROM rooms WHERE code IN '+
    '(SELECT code FROM rooms WHERE expires<=? ORDER BY expires LIMIT 16)').bind(now);
  for (let attempt=0; attempt<3; attempt++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n & 31]).join('');
    const insert = db.prepare(
      'INSERT INTO rooms(code,mode,seed,expires,akey,aname,atime) VALUES(?,?,?,?,?,?,?) '+
      'ON CONFLICT(code) DO NOTHING RETURNING *'
    ).bind(code,mode,seed,expires,player,name,now);
    const [,result] = await db.batch([cleanup,insert]);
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
  const fail = (error,status=400) => send({error},status);
  const origin = request.headers.get('origin');
  if (origin && origin !== site && origin !== new URL(request.url).origin) return fail('origin',403);
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (request.method !== 'POST') return fail('method',405);

  const data = await parse(request).catch(()=>null);
  if (!data || typeof data.key !== 'string' || !/^[a-f0-9]{64}$/.test(data.key)) return fail('invalid');
  const {action,mode,key,moves} = data;
  const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
  const name = typeof data.name === 'string' ? data.name.normalize('NFKC').trim() : '';
  const validName = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·.-]{0,11}$/u.test(name);
  if (!['create','join','sync'].includes(action)) return fail('invalid');
  if (action === 'create') {
    if (!['live','async'].includes(mode)) return fail('invalid');
    if (!validName) return fail('name');
  } else if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return fail('invalid');
  if (moves !== undefined && (typeof moves !== 'string' || moves.length>30000 || /[^urdl]/.test(moves)))
    return fail('replay',422);
  if (action !== 'sync' && moves) return fail('invalid');

  try {
    const player = await identity(key);
    if (action === 'create') {
      const row = await create(db,mode,player,name);
      return row ? send(publicRoom(row,'a')) : fail('unavailable',503);
    }

    const read = () => db.prepare('SELECT * FROM rooms WHERE code=? AND expires>?')
      .bind(code,Date.now()).first();
    let row = await read();
    if (!row) return fail('missing',404);
    const side = row.akey===player ? 'a' : row.bkey===player ? 'b' : null;
    if (action === 'join') {
      if (side) return send(publicRoom(row,side));
      if (row.bkey) return fail('full',409);
      if (row.mode==='async' && !row.adone) return fail('waiting',409);
      if (!validName) return fail('name');
      const now = Date.now();
      const joined = await db.prepare(
        'UPDATE rooms SET bkey=?,bname=?,btime=?,start=? '+
        'WHERE code=? AND expires>? AND akey=? AND bkey IS NULL RETURNING *'
      ).bind(player,name,now,row.mode==='live' ? now+4500 : null,code,now,row.akey).first();
      if (joined) return send(publicRoom(joined,'b'));
      // Two guests may have read the same vacant seat, including a retried join.
      row = await read();
      if (!row) return fail('missing',404);
      return row.bkey===player ? send(publicRoom(row,'b')) : fail('full',409);
    }

    if (!side) return fail('invalid',403);
    if (moves===undefined || moves===row[side+'moves']) return send(publicRoom(row,side));
    if (row.mode==='live') {
      if (!row.start) return fail('waiting',409);
      const elapsed = Date.now()-row.start;
      if (elapsed<0 || moves.length>Math.floor(elapsed/180)+2) return fail('early',409);
    }
    if (row[side+'done'] || !moves.startsWith(row[side+'moves'])) return fail('replay',422);
    const game = replay(Game,row,moves);
    if (!game) return fail('replay',422);

    // Both boards share each target. Only the first accepted hit claims it.
    // A losing concurrent write merges the latest claims and recomputes points
    // from the verified contacts; targets have no effect on the movement path.
    for (let attempt=0; attempt<3; attempt++) {
      const previous = row[side+'moves'];
      if (moves===previous) return send(publicRoom(row,side));
      if (row[side+'done'] || !moves.startsWith(previous)) return fail('replay',422);
      const claims = JSON.parse(row.claims);
      for (const wave of game.hits) claims[wave] ??= side;
      const score = game.score + Object.values(claims).filter(owner=>owner===side).length * 5;
      const now = Date.now();
      const saved = await db.prepare(
        'UPDATE rooms SET '+side+'moves=?, '+side+'score=?, '+side+'done=?, '+side+'time=?, claims=? '+
        'WHERE code=? AND expires>? AND '+side+'key=? AND '+side+'moves=? AND claims=? RETURNING *'
      ).bind(moves,score,game.done,now,JSON.stringify(claims),code,now,player,previous,row.claims).first();
      if (saved) return send(publicRoom(saved,side));
      row = await read();
      if (!row) return fail('missing',404);
      if (row[side+'key']!==player) return fail('invalid',403);
    }
    return fail('unavailable',503);
  } catch {
    return fail('unavailable',503);
  }
}
