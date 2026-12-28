// Server-owned party games. Each room uses one serialized, versioned snapshot.
// Inputs are turns only. Positions, pickups, collisions and time are authoritative.
const N=19,step=300,dirs={u:[0,-1],r:[1,0],d:[0,1],l:[-1,0]},reverse={u:'d',d:'u',l:'r',r:'l'};
const capacities=new Map([['invert',2],['copy',2],['four',4],['team',2]]);
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeOf=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n&31]).join('');
function drop(g,kind) {
  const busy=new Set([...g.snakes.flatMap(s=>s.body),...g.items.map(it=>it.at)]);
  const cells=Array.from({length:N*N},(_,i)=>i).filter(i=>!busy.has(i));
  if(cells.length)g.items.push({at:cells[Math.floor(Math.random()*cells.length)],kind});
}
export function begin(mode,now){
  const starts=[[4,4,'r'],[14,14,'l'],[14,4,'d'],[4,14,'u']];
  if(mode==='team')starts[0]=[4,9,'r'];
  const snakes=starts.slice(0,mode==='team'?1:capacities.get(mode)).map(([x,y,dir])=>{
    const [dx,dy]=dirs[dir],at=y*N+x;
    return {dir,body:[at,at-dx-dy*N,at-2*(dx+dy*N)],score:0,dead:false,flip:0,penalty:0,queue:[],cross:0};
  });
  const g={snakes,items:[],mode,starts:now+3000,tick:0,trail:{},ended:false};
  for(const s of snakes)g.items.push({at:s.body[0]+(dirs[s.dir][0]+dirs[s.dir][1]*N)*3,kind:'bag'});
  if(mode==='invert')for(const at of [4*N+9,14*N+9])g.items.push({at,kind:'flip'});
  if(mode==='four')g.items.push({at:9*N+9,kind:'granny'});
  return g;
}
export function advance(g,now) {
  const total=Math.min(300,Math.floor((now-g.starts)/step));
  while(!g.ended&&g.tick<total){
    const next=g.snakes.map(s=>{
      if(s.dead)return -1;
      if(s.queue.length)s.dir=s.queue.shift();
      const [dx,dy]=dirs[s.dir],x=s.body[0]%N+dx,y=Math.floor(s.body[0]/N)+dy;
      return x<0||y<0||x>=N||y>=N?-1:y*N+x;
    });
    const occupied=new Set(g.snakes.flatMap((s,i)=>s.dead?[]:g.items.some(it=>it.at===next[i])?s.body:s.body.slice(0,-1)));
    g.tick++;
    for(const [i,s] of g.snakes.entries()){
      if(s.dead)continue;
      const to=next[i];
      if(to===-1||occupied.has(to)||next.indexOf(to)!==next.lastIndexOf(to)){s.dead=true;s.body=[];continue;}
      s.body.unshift(to);
      const item=g.items.find(it=>it.at===to);
      if(item){
        s.score+=item.kind==='granny'?5:1;
        if(item.kind==='flip'){
          const target=g.snakes[1-i];target.flip=g.tick+10;target.queue=[];
        }
        item.at=-1;
      }else s.body.pop();
      if(g.mode==='copy'){
        if(g.trail[to]!==undefined && g.trail[to]!==i){
          s.cross++;
          if(s.cross/g.tick>.25 && s.cross>=3 && s.cross%3===0){s.score-=2;s.penalty+=2;}
        }
        g.trail[to]??=i;
      }
    }
    const eaten=g.items.filter(it=>it.at===-1);
    g.items=g.items.filter(it=>it.at!==-1);
    for(const it of eaten)drop(g,it.kind);
    const left=g.snakes.filter(s=>!s.dead).length;
    g.ended=left<(g.mode==='team'?1:2)||g.tick>=300;
  }
}
export function turn(g,seat,dir) {
  const s=g.snakes[g.mode==='team'?0:seat];
  if(!Object.hasOwn(dirs,dir)||g.ended||!s||s.dead||s.queue.length>=2)return false;
  if(g.mode==='team'&&('ud'.includes(dir)?0:1)!==seat)return false;
  if(g.tick<s.flip)dir=reverse[dir];
  const prev=s.queue.at(-1)||s.dir;
  if(dir===prev||reverse[prev]===dir)return false;
  s.queue.push(dir);return true;
}
export async function club(db,d,id,now,send,fail){
  const {op,mode}=d;
  const name=typeof d.name==='string'?d.name.trim().normalize('NFKC'):'';
  if(['create','join'].includes(op)&&!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _·.-]{0,11}$/u.test(name))return fail('name');
  const response=(code,state,seat)=>send({code,seat,now,mode:state.mode,capacity:capacities.get(state.mode),
    names:state.seats.map(s=>s.name),ready:state.seats.map(s=>s.ready),game:state.game});
  if(op==='create'){
    if(!capacities.has(mode))return fail('invalid');
    const state={mode,seats:[{id,name,ready:false}],game:null};
    const code=codeOf();
    await db.batch([db.prepare('DELETE FROM clubs WHERE code IN (SELECT code FROM clubs WHERE expires<=? LIMIT 12)').bind(now),
      db.prepare('INSERT INTO clubs(code,expires,revision,state) VALUES(?,?,0,?)').bind(code,now+7200000,JSON.stringify(state))]);
    return response(code,state,0);
  }
  const {code}=d;
  if(typeof code!=='string'||!/^[A-HJ-NP-Z2-9]{8}$/.test(code)||!['join','vote','poll','turn'].includes(op))return fail('invalid');
  for(let retry=0;retry<5;retry++){
    const row=await db.prepare('SELECT revision,state FROM clubs WHERE code=? AND expires>?').bind(code,now).first();
    if(!row)return fail('missing',404);
    const state=JSON.parse(row.state),{seats,game}=state;
    let seat=seats.findIndex(p=>p.id===id);
    if(seat<0){
      if(op!=='join')return fail('invalid',403);
      if(seats.length>=capacities.get(state.mode))return fail('full',409);
      seat=seats.push({id,name,ready:false})-1;
    }
    if(game)advance(game,now);
    if(op==='vote'){
      if(typeof d.ready!=='boolean'||game&&!game.ended||d.round!==(game?.starts||0))return fail('late',409);
      seats[seat].ready=d.ready;
      if(seats.length===capacities.get(state.mode)&&seats.every(p=>p.ready)){
        state.game=begin(state.mode,now);
        seats.forEach(p=>p.ready=false);
      }
    }
    if(op==='turn'&&game&&d.round===game.starts)turn(game,seat,d.dir);
    const json=JSON.stringify(state);
    if(json===row.state)return response(code,state,seat);
    const saved=await db.prepare('UPDATE clubs SET state=?,revision=revision+1 WHERE code=? AND revision=? RETURNING revision').bind(json,code,row.revision).first();
    if(saved)return response(code,state,seat);
  }
  return fail('busy',409);
}
