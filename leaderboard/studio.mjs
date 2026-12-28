// The daily competition and opt-in ghost challenges have separate publication rules.
import {parse, fingerprint} from './scores.mjs';
import {club} from './club.mjs';
const site='https://thegllrf.github.io';
const dayAt=now=>new Date(now+28800000).toISOString().slice(0,10);
export const validName=name=>typeof name==='string' && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·.-]{0,11}$/u.test(name);
export async function studio(request,db,Game) {
  const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':site,'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type','X-Content-Type-Options':'nosniff'};
  const send=(obj,status=200)=>Response.json(obj,{status,headers});
  const fail=(error,status=400)=>send({error},status);
  const origin=request.headers.get('origin');
  if(origin&&origin!==site&&origin!==new URL(request.url).origin)return fail('origin',403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return fail('method',405);
  const d=await parse(request).catch(()=>null);
  if(typeof d?.key!=='string'||!/^[a-f0-9]{64}$/.test(d.key))return fail('invalid');
  const player=await fingerprint(d.key),now=Date.now(),day=dayAt(now),yesterday=dayAt(now-86400000);
  const {action,game}=d;
  try{
    if(action==='club')return await club(db,d,player,now,send,fail);
    if(action==='ghosts'){
      const {results}=await db.prepare('SELECT work_id AS work,name,score,player=? AS me FROM scores WHERE ghost IS NOT NULL AND work_id IS NOT NULL ORDER BY score DESC,achieved LIMIT 50').bind(player).all();
      const mine=await db.prepare('SELECT work_id FROM scores WHERE player=? AND ghost IS NOT NULL').bind(player).first();
      return send({rows:results,mine:!!mine});
    }
    if(action==='ghost'){
      if(typeof d.work!=='string'||d.work.length!==36)return fail('invalid');
      const row=await db.prepare('SELECT name,ghost FROM scores WHERE work_id=? AND player!=? AND ghost IS NOT NULL').bind(d.work,player).first();
      return row?send({name:row.name,game:JSON.parse(row.ghost)}):fail('removed',404);
    }
    if(action==='hideGhost'){
      await db.prepare('UPDATE scores SET ghost=NULL WHERE player=?').bind(player).run();
      return send({ok:true});
    }
    if(action==='publishGhost'){
      if(game?.race!==undefined||game?.rules!==2||!Game.verifiedGame(game))return fail('replay',422);
      const {cols,rows,seed,moves,score,rules}=game;
      const run=await fingerprint(JSON.stringify([cols,rows,seed,moves]));
      const row=await db.prepare('UPDATE scores SET ghost=? WHERE player=? AND run=? AND work_id IS NOT NULL RETURNING work_id')
        .bind(JSON.stringify({cols,rows,seed,moves,score,rules}),player,run).first();
      return row?send({ok:true}):fail('best',409);
    }
    if(!['today','enter','withdraw'].includes(action))return fail('invalid');
    const brief={...Game.brief(day),rules:3},statements=[];
    if(action==='enter'){
      const name=typeof d.name==='string'?d.name.normalize('NFKC').trim():'';
      if(!validName(name))return fail('name');
      if(day!==d.day)return fail('closed',409);
      if(game?.cols!==15||game.rows!==17||game.seed!==brief.seed||game.race!==undefined)return fail('replay',422);
      // A tab opened before the upgrade may finish an ordinary round. Never let
      // it choose the old physics or claim a route that depends on a clipped tail.
      if(game.rules!==brief.rules&&game.rules!==2)return fail('replay',422);
      // The Beijing date selects the design scoring policy, even for a stale tab.
      const verified=Game.verifiedGame({...game,rules:brief.rules,segmented:brief.segmented});
      if(game.rules!==brief.rules&&(!verified||verified.bccHits))return fail('rules',409);
      if(!verified)return fail('replay',422);
      const points=verified.score+verified.designBonus(brief.metric);
      statements.push(db.prepare('INSERT INTO daily(day,player,name,points,score,achieved,drawing) VALUES(?,?,?,?,?,?,?) '+
        'ON CONFLICT(day,player) DO UPDATE SET name=excluded.name,points=excluded.points,score=excluded.score,achieved=excluded.achieved,drawing=excluded.drawing WHERE excluded.points>daily.points')
        .bind(day,player,name,points,verified.score,now,JSON.stringify(verified.drawing())));
      statements.push(db.prepare('UPDATE daily SET name=? WHERE day=? AND player=? AND name<>?').bind(name,day,player,name));
      statements.push(db.prepare('DELETE FROM daily WHERE rowid IN (SELECT rowid FROM daily WHERE day<? LIMIT 30)').bind(yesterday));
    }
    if(action==='withdraw')statements.push(db.prepare('DELETE FROM daily WHERE player=?').bind(player));
    statements.push(db.prepare('SELECT name,points,score,player=? AS me FROM daily WHERE day=? ORDER BY points DESC,achieved,player LIMIT 30').bind(player,day),
      db.prepare('SELECT name,points,1+(SELECT COUNT(*) FROM daily WHERE day=? AND points>d.points) AS rank FROM daily d WHERE day=? AND player=?').bind(day,day,player),
      db.prepare('SELECT name,points,score,drawing,player=? AS me FROM daily WHERE day=? ORDER BY points DESC,achieved,player LIMIT 1').bind(player,yesterday),
      db.prepare('SELECT 1 FROM daily WHERE day=? AND player=?').bind(yesterday,player));
    const [board,me,winners,old]=(await db.batch(statements)).slice(-4);
    const winner=winners.results[0];
    if(winner){winner.drawing=JSON.parse(winner.drawing);winner.brief=Game.brief(yesterday);}
    return send({brief,rows:board.results,mine:me.results[0]||null,winner:winner||null,prior:!!old.results.length});
  }catch{return fail('unavailable',503);}
}
