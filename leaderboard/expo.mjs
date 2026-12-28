// /api/expo. The only public works are the current opt-in rows in scores.
// A vote belongs to a specific work, not its author or a later personal best.
const site = 'https://thegllrf.github.io';
const day = 86400000, span = 7 * day, minute = 60000;
const prizes = [
  ['最佳建筑设计','盲审胜票','票'],
  ['最佳空间叙事','不重复的路线','格'],
  ['最佳医药费利用','刷到的医药费','次'],
  ['最具融资潜力','展厅点赞','赞'],
  ['评委看不懂但大受震撼奖','重复经过的路线','步']
];
const eligible = 's.work_id IS NOT NULL AND s.drawing IS NOT NULL';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
function weekStart(now) {
  const local = new Date(now + 8 * 3600000);
  return now - local.getTime() % day - ((local.getUTCDay()+6)%7) * day;
}
async function hash(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('');
}
async function parse(req) {
  if (!req.body || Number(req.headers.get('content-length'))>1024) return null;
  const decoder = new TextDecoder('utf-8',{fatal:true}), reader = req.body.getReader();
  let body = '', length = 0;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) return JSON.parse(body + decoder.decode());
    length += value.byteLength;
    if (length > 1024) { await reader.cancel(); return null; }
    body += decoder.decode(value,{stream:true});
  }
}

// First visit after Monday 00:00 in Beijing settles the previous week atomically.
// Include work exhibited that week or voted on that week. Keep the winning
// identity, never a copy of the name, artwork or score after withdrawal.
async function settle(db,week) {
  const prior=week-span;
  const [check]=await db.batch([db.prepare('SELECT 1 FROM expo_awards WHERE week=? LIMIT 1').bind(prior)]);
  if (check.results.length) return;
  await db.batch([db.prepare(`
    WITH entries AS (
      SELECT s.player,s.work_id AS work,s.achieved,
        COUNT(v.work) AS votes, COUNT(v.rival) AS wins,
        json_array_length(s.drawing,'$.drawing.edges') AS distance,
        COALESCE(json_extract(s.drawing,'$.bonusCount'),0) AS medical,
        json_extract(s.drawing,'$.drawing.steps') AS steps
      FROM scores s LEFT JOIN expo_votes v ON v.week=?1 AND v.work=s.work_id
      WHERE ${eligible} AND s.achieved<?2 AND json_valid(s.drawing)
      GROUP BY s.player
      HAVING s.achieved>=?1 OR COUNT(v.work)>0
    ), categories(prize) AS (VALUES (0),(1),(2),(3),(4)), marks AS (
      SELECT prize,work,player,achieved,votes,
        CASE prize WHEN 0 THEN wins WHEN 1 THEN distance WHEN 2 THEN medical
                   WHEN 3 THEN votes-wins ELSE steps-distance END AS points
      FROM entries CROSS JOIN categories
    ), ranked AS (
      SELECT *,ROW_NUMBER() OVER(PARTITION BY prize ORDER BY points DESC,votes DESC,achieved,work) AS pos
      FROM marks WHERE points>0
    )
    INSERT OR IGNORE INTO expo_awards(week,prize,work,player,value)
    SELECT ?1,c.prize,r.work,r.player,r.points FROM categories c
      LEFT JOIN ranked r ON c.prize=r.prize AND r.pos=1`).bind(prior,week)]);
}

async function awards(db,week,voter,show) {
  await settle(db,week);
  const queries=[db.prepare('SELECT week,prize FROM expo_awards WHERE player=? ORDER BY week DESC,prize LIMIT 20').bind(voter)];
  if (show) queries.push(db.prepare(`
    SELECT a.prize,a.value,s.name,s.work_id AS work,s.score,s.drawing
    FROM expo_awards a LEFT JOIN scores s ON s.work_id=a.work AND s.player=a.player
    WHERE a.week=? ORDER BY a.prize`).bind(week-span));
  const [own,all]=await db.batch(queries);
  const list=own.results.map(r=>({title:prizes[r.prize][0],week:r.week}));
  const result={won:!!list.length,awards:list};
  if (show) {
    result.week=week-span;
    result.winners=all.results.map(row=>{
      const [title,metric,unit]=prizes[row.prize];
      return {title,metric,unit,withdrawn:!!row.value&&!row.work,
        winner:row.work&&row.drawing?{work:row.work,name:row.name,score:row.score,
          value:row.value,edges:JSON.parse(row.drawing).drawing.edges}:null};
    });
  }
  return result;
}

const summary=`
  SELECT s.work_id AS work,s.name,s.score,s.drawing,s.player=? AS mine,
    COUNT(v.work) AS votes,COUNT(v.rival) AS wins,MAX(CASE WHEN v.voter=? THEN 1 ELSE 0 END) AS voted
  FROM scores s LEFT JOIN expo_votes v ON v.week=? AND v.work=s.work_id
  WHERE ${eligible}`;
function artwork(row) {
  const {drawing,bonusCount=0}=JSON.parse(row.drawing);
  return {work:row.work,name:row.name,score:row.score,edges:drawing.edges,steps:drawing.steps,bonusCount,
    votes:row.votes,wins:row.wins,likes:row.votes-row.wins,voted:!!row.voted,mine:!!row.mine};
}
async function gallery(db,week,voter,page) {
  const perPage=6;
  const [list,total]=await db.batch([
    db.prepare(summary+` GROUP BY s.player ORDER BY votes DESC,s.achieved DESC,s.work_id LIMIT ? OFFSET ?`)
      .bind(voter,voter,week,perPage,page*perPage),
    db.prepare('SELECT COUNT(*) AS n FROM scores s WHERE '+eligible)
  ]);
  return {week,total:total.results[0].n,page,perPage,works:list.results.map(artwork)};
}

// Reuse a pending ballot. The opaque token locks its two sides to this voter;
// neither a public work ID nor its author is sent until the vote is accepted.
async function pending(db,voter,week,now) {
  const [pair]=await db.batch([db.prepare(`
    SELECT p.token,a.drawing AS lhs,b.drawing AS rhs
    FROM expo_pairs p JOIN scores a ON a.work_id=p.left_id JOIN scores b ON b.work_id=p.right_id
    WHERE p.voter=? AND p.expires>? AND a.player<>p.voter AND b.player<>p.voter
      AND a.drawing IS NOT NULL AND b.drawing IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM expo_votes v WHERE v.week=? AND v.voter=p.voter
        AND v.work IN(p.left_id,p.right_id))`).bind(voter,now,week)]);
  const row=pair.results[0];
  return row?{token:row.token,choices:[row.lhs,row.rhs].map(text=>JSON.parse(text).drawing.edges)}:null;
}
async function blind(db,week,now,voter,source) {
  const existing=await pending(db,voter,week,now);
  if (existing) return {week,pair:existing};
  const [seen,candidates]=await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM expo_votes WHERE week=? AND voter=?').bind(week,voter),
    db.prepare(`SELECT s.work_id FROM scores s WHERE ${eligible} AND s.player<>?
      AND NOT EXISTS(SELECT 1 FROM expo_votes v WHERE v.week=? AND v.voter=? AND v.work=s.work_id)
      ORDER BY RANDOM() LIMIT 2`).bind(voter,week,voter)
  ]);
  if (seen.results[0].n>=30) return {week,pair:null,limited:true};
  if (candidates.results.length<2) return {week,pair:null};
  const [a,b]=candidates.results;
  const expires=Math.min(week+span,now+10*minute);
  const [,added]=await db.batch([
    db.prepare('DELETE FROM expo_pairs WHERE voter IN (SELECT voter FROM expo_pairs WHERE expires<=? LIMIT 32)').bind(now),
    db.prepare(`INSERT INTO expo_pairs (voter,token,left_id,right_id,expires,source)
      SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM expo_pairs WHERE source=? AND expires>?)<80
      ON CONFLICT(voter) DO UPDATE SET token=excluded.token,left_id=excluded.left_id,
        right_id=excluded.right_id,expires=excluded.expires,source=excluded.source`)
      .bind(voter,crypto.randomUUID(),a.work_id,b.work_id,expires,source,source,now)
  ]);
  if (!added.meta.changes) return {error:'limit'};
  return {week,pair:await pending(db,voter,week,now)};
}

async function vote(db,week,now,voter,source,data) {
  const blind=data.action==='vote';
  let target=data.work,rival=null,left,right;
  if (blind) {
    const [result]=await db.batch([db.prepare(
      'SELECT left_id,right_id FROM expo_pairs WHERE voter=? AND token=? AND expires>?'
    ).bind(voter,data.token,now)]);
    if (!result.results.length) return {error:'stale'};
    ({left_id:left,right_id:right}=result.results[0]);
    [target,rival]=data.side===0?[left,right]:[right,left];
  }
  // Recheck both current works, token and all quotas in the same INSERT.
  const [write,read]=await db.batch([
    db.prepare(`INSERT OR IGNORE INTO expo_votes(week,voter,work,rival,created,source)
      SELECT ?1,?2,?3,?4,?5,?6 FROM scores s WHERE s.work_id=?3 AND s.player<>?2
        AND s.drawing IS NOT NULL
        AND (?4 IS NULL OR EXISTS(
          SELECT 1 FROM expo_pairs p JOIN scores r ON r.work_id=?4 AND r.drawing IS NOT NULL
          WHERE p.voter=?2 AND p.token=?7 AND p.expires>?5 AND r.player<>?2
          AND NOT EXISTS(SELECT 1 FROM expo_votes WHERE week=?1 AND voter=?2 AND work=?4)))
        AND (SELECT COUNT(*) FROM expo_votes WHERE week=?1 AND voter=?2)<30
        AND (SELECT COUNT(*) FROM expo_votes WHERE week=?1 AND voter=?2 AND created>?8)<10
        AND (SELECT COUNT(*) FROM expo_votes WHERE source=?6 AND created>?8)<60`)
      .bind(week,voter,target,rival,now,source,blind?data.token:null,now-minute),
    db.prepare(summary+' AND s.work_id IN (?,?) GROUP BY s.player').bind(voter,voter,week,target,rival)
  ]);
  const rows=read.results;
  if (rows.length!==(blind?2:1)) return {error:'stale'};
  if (rows.some(r=>r.mine)) return {error:'self'};
  if (!write.meta.changes) return {error:rows.some(r=>r.voted)?'duplicate':'limit'};
  const works=rows.map(artwork);
  return {week,works:blind?[left,right].map(id=>works.find(w=>w.work===id)):works};
}

export async function expo(request,db,Game) {
  const headers={'Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff',
    'Access-Control-Allow-Origin':site,'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type'};
  const send=(obj,status=200)=>Response.json(obj,{status,headers});
  const fail=(error,status=400)=>send({error},status);
  const origin=request.headers.get('origin');
  if(origin&&origin!==site&&origin!==new URL(request.url).origin)return fail('origin',403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return fail('method',405);
  const data=await parse(request).catch(()=>null);
  if(!data || typeof data.key!=='string'|| !/^[a-f0-9]{64}$/.test(data.key) ||
    !['status','awards','gallery','blind','like','vote'].includes(data.action))return fail('invalid');
  const {action,page=0}=data;
  if (!Number.isSafeInteger(page)||page<0||page>100000) return fail('invalid');
  const now=Date.now(),week=weekStart(now);
  if(action==='like'||action==='vote'){
    if(data.week!==week)return fail('stale',409);
    if(action==='like'?(typeof data.work!=='string'||!uuid.test(data.work)):
      (typeof data.token!=='string'||!uuid.test(data.token)||![0,1].includes(data.side)))return fail('invalid');
  }
  try {
    const voter=await hash(data.key);
    if (action==='status'||action==='awards') return send(await awards(db,week,voter,action==='awards'));
    if (action==='gallery')return send(await gallery(db,week,voter,page));
    const address=request.headers.get('CF-Connecting-IP');
    const source=address?await hash('expo:'+week+':'+address):voter;
    const result=action==='blind'?await blind(db,week,now,voter,source):await vote(db,week,now,voter,source,data);
    if(result.error)return fail(result.error,result.error==='limit'?429:result.error==='self'?403:409);
    return send(result);
  } catch {return fail('unavailable',503);}
}
