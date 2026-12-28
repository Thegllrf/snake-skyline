// Only explicitly public live boards are readable. Archived rounds and stale
// boards never appear in the directory, even with a previously valid room code.
import {parse, identity, snapshot, publicCheers} from './rooms.mjs';

const site='https://thegllrf.github.io';
const kinds=['go','wow','turn','grad','flower','hat','tower'];
const visible="watchable=1 AND listed=1 AND lobby=1 AND pass='' AND mode='live' "+
  'AND length(code)=8 AND bkey IS NOT NULL AND start IS NOT NULL AND expires>?';
const active=' NOT (adone>0 AND bdone>0) AND max(start,atime,btime)>?';
const ttl=25000;

export async function spectate(request,db,Game) {
  const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':site,'Vary':'Origin',
    'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type',
    'X-Content-Type-Options':'nosniff'};
  const send=(body,status=200)=>Response.json(body,{status,headers});
  const fail=(error,status=400)=>send({error},status);
  const origin=request.headers.get('origin');
  if (origin && origin!==site && origin!==new URL(request.url).origin) return fail('origin',403);
  if (request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if (request.method!=='POST')return fail('method',405);
  const data=await parse(request,1024).catch(()=>null);
  if(!data || !['list','watch','cheer'].includes(data.action))return fail('invalid');
  const {action,code,kind,key,round}=data;
  const now=Date.now();
  try {
    if(action==='list'){
      const {results}=await db.prepare('SELECT code,title,round,aname,ascore,bname,bscore FROM rooms WHERE '+
        visible+' AND '+active+' ORDER BY start DESC LIMIT 20').bind(now,now-ttl).all();
      return send({rooms:results});
    }
    if(typeof code!=='string'||!/^[A-HJ-NP-Z2-9]{8}$/.test(code))return fail('invalid');
    if(action==='cheer') {
      if(typeof key!=='string' || !/^[0-9a-f]{64}$/.test(key) || !Number.isSafeInteger(round) ||
         round<1 || !kinds.includes(kind))return fail('invalid');
      const sender=await identity(key);
      const room=await db.prepare('SELECT akey,bkey,cheers FROM rooms WHERE code=? AND round=? AND '+
        visible+' AND '+active).bind(code,round,now,now-ttl).first();
      if(!room)return fail('missing',404);
      if(sender===room.akey || sender===room.bkey)return fail('playing',403);
      // Keep six short-lived, preset reactions at most. A compare-and-swap prevents
      // simultaneous taps from bypassing either per-viewer or per-room cooldowns.
      const messages=JSON.parse(room.cheers).filter(e=>e.at>now-6000);
      if(messages.some(e=>now-e.at<(e.sender===sender?3000:750)))return fail('slow',429);
      messages.push({sender,kind,at:now});
      const sent=await db.prepare('UPDATE rooms SET cheers=? WHERE code=? AND round=? AND cheers=? AND '+
        visible+' AND '+active+' RETURNING cheers')
        .bind(JSON.stringify(messages.slice(-6)),code,round,room.cheers,now,now-ttl).first();
      return sent?send({cheers:publicCheers(sent,now)}):fail('slow',429);
    }
    // Use a short post-game grace period for spectators already in the room.
    const row=await db.prepare('SELECT code,title,round,start,seed,claims,cheers,aname,bname,'+
      'adone,bdone,ascore,bscore,aview,bview FROM rooms WHERE code=? AND '+visible+
      ' AND max(start,atime,btime)>CASE WHEN adone>0 AND bdone>0 THEN ? ELSE ? END')
      .bind(code,now,now-90000,now-ttl).first();
    if(!row)return fail('missing',404);
    const board=side=>{
      const view=row[side+'view']?JSON.parse(row[side+'view']):snapshot(new Game(15,17,row.seed,1));
      return {...view,name:row[side+'name'],score:row[side+'score'],done:Boolean(row[side+'done'])};
    };
    const a=board('a'),b=board('b');
    const target=Game.raceTarget(row.seed,Math.max(a.tick,b.tick));
    const bonus=target && !JSON.parse(row.claims)[target.wave]?target:null;
    return send({code,title:row.title,round:row.round,start:row.start,now,a,b,bonus,cheers:publicCheers(row,now)});
  } catch {return fail('unavailable',503);}
}
