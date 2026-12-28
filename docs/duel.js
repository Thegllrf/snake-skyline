(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const endpoint='https://snake-skyline-scores.handymedal256.chatgpt.site/api/rooms';
  const base='https://thegllrf.github.io/snake-skyline/';
  const directions={u:'up',d:'down',r:'right',l:'left'};
  const liveStep=180;
  const errors={invalid:'请填 8 位房号。',name:'昵称用 1–12 个字，以文字或数字开头。',
    missing:'房间不存在或已过期。',full:'这个房间已经满员。',waiting:'房主还没跑完，等一会再来。',
    replay:'记录和服务器不一致，请从大厅重进房间。'};
  const opposite=s=>s==='a'?'b':'a';
  function advance(g,moves,limit=moves.length){
    while(g.state==='playing' && g.moves.length<Math.min(limit,moves.length)){
      const dir=directions[moves[g.moves.length]];
      if(dir!==g.dir) g.turn(dir);
      g.step();
    }
  }
  function award(g,count) {
    if(count===g.bonusCount)return;
    g.score+=(count-g.bonusCount)*5;
    g.bonusCount=count;
    if(g.food)g.food.kind=g.score%10===9?'diploma':g.food.kind==='diploma'?'LV':g.food.kind;
  }
  function restore(data){
    if(!data?.race||data.rules===2){
      const g=SnakeGame.verifiedGame(data);
      if(g&&data?.race)g.race=data.race;
      return g;
    }
    const n=data.bonusCount;
    if(!Number.isInteger(n)||n<0||n>201)return null;
    const g=SnakeGame.verifiedGame({...data,score:data.score-5*n,bonusCount:0});
    if(g){award(g,n);g.race=data.race;}
    return g;
  }
  window.makeDuel=({panel,begin,read,save,unlock,notify,portrait})=>{
    let key=read('roomKey','');
    if(!/^[a-f0-9]{64}$/.test(key)){
      key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
      save('roomKey',key);
    }
    let session=null,epoch=0,clock;
    function clear(){
      epoch++;clearTimeout(clock);session=null;
      $('cabinet').classList.remove('paired');
      $('rival').hidden=$('matchLabels').hidden=true;
    }
    async function post(fields){
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5500);
      try{
        const response=await fetch(endpoint,{method:'POST',body:JSON.stringify({...fields,key}),
          signal:controller.signal,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
        const r=await response.json();
        if(!response.ok)throw new Error(r.error);
        return r;
      } finally {clearTimeout(timeout);}
    }
    function open(code=''){
      clear();
      const id=epoch,last=read('lastRoom',null),offline=location.protocol==='file:';
      panel('lobby','对战大厅','返回首页',`
        <div id="lobby">
          <button id="versusAI" class="mode"><i>01</i><span>挑战 AI 建筑师<small>训练 ${window.Architect?.episodes??'…'} 局 · 同步走，你结束时比分</small></span></button>
          ${offline?'<p>好友联机请前往 <a href="'+base+'#battle">在线大厅</a>。</p>':`
          <input id="roomName" aria-label="对战昵称" autocomplete="off" maxlength="12" placeholder="你的昵称，最多 12 字">
          <form class="fields" id="joinForm">
            <input id="joinCode" aria-label="房号" placeholder="8 位房号" autocomplete="off" autocapitalize="characters" maxlength="8">
            <button id="joinRoom" type="submit">加入房间</button>
          </form>
          <div id="roomHint" role="status"></div>
          <button id="createLive" class="mode"><i>02</i><span>实时联机<small>邀请好友同时开跑 · 一份医药费，两条蛇抢</small></span></button>
          <button id="createAsync" class="mode"><i>03</i><span>分时挑战<small>先跑一局，再发链接让好友挑战你的回放</small></span></button>
          <div class="roomTip">两人房 · 昵称与走法在房间内共享。实时房保留 2 小时，分时房 7 天。上全球榜需另行提交。</div>
          ${last?.expires>Date.now()?'<button id="rejoin"></button>':''}`}
        </div>`);
      const bot=$('versusAI');
      bot.onclick=ai;
      if(!window.Architect){
        const script=document.querySelector('script[src*="architect.js"]');
        const refresh=()=>{
          if(!bot.isConnected)return;
          bot.disabled=!window.Architect;
          bot.querySelector('small').textContent=window.Architect?
            '训练 '+Architect.episodes+' 局 · 同步走，你结束时比分':'模型未加载，请刷新重试';
        };
        bot.disabled=true;
        bot.querySelector('small').textContent='正在加载 AI…';
        if(document.readyState==='complete')refresh();
        else window.addEventListener('load',refresh,{once:true});
        script?.addEventListener('load',refresh,{once:true});
      }
      if(offline)return;
      $('roomName').value=read('roomName',read('nickname',''))||'蛇同学'+Math.floor(Math.random()*900+100);
      $('joinCode').value=code;
      if(code)$('roomHint').textContent='收到邀请！确认昵称后点「加入房间」。';
      async function enter(mode,invite){
        unlock();
        const name=$('roomName').value.trim().normalize('NFKC');
        const buttons=$('lobby').querySelectorAll('button');
        buttons.forEach(b=>b.disabled=true);
        $('roomHint').textContent='正在连接房间…';
        const sent=performance.now();
        try{
          const r=await post(mode?{action:'create',mode,name}:{action:'join',name,code:invite});
          if(id!==epoch)return;
          save('roomName',r[r.side].name);
          save('lastRoom',{code:r.code,expires:r.expires});
          const s=session={mode:r.mode,r,peer:opposite(r.side),name:r[r.side].name};
          if(r.mode==='live'&&!r.b)wait(s);
          else prepare(s,sent);
        }catch(e){
          if(id!==epoch)return;
          $('roomHint').textContent=errors[e.message]||'暂时连不上房间，请重试。';
          buttons.forEach(b=>b.disabled=false);
        }
      }
      $('createLive').onclick=()=>enter('live');
      $('createAsync').onclick=()=>enter('async');
      $('joinForm').onsubmit=e=>{e.preventDefault();enter(null,$('joinCode').value.trim().toUpperCase());};
      if($('rejoin')){
        $('rejoin').textContent='返回上次房间 · '+last.code;
        $('rejoin').onclick=()=>enter(null,last.code);
      }
    }
    function invite(s){
      const box=$('invite');
      box.hidden=false;
      box.innerHTML='<span id="roomCode"></span><button id="copyRoom">复制邀请链接</button>';
      $('roomCode').textContent=s.r.code;
      const button=$('copyRoom'),url=base+'#room='+s.r.code;
      button.onclick=async()=>{
        try{await navigator.clipboard.writeText(url);button.textContent='链接已复制';}
        catch{window.prompt('复制这个链接邀请好友',url);}
      };
    }
    function wait(s){
      panel('room','实时联机','返回首页','<p>发房号或链接给一位好友。对方加入后自动倒计时。</p><div id="invite"></div><p id="roomHint" role="status">等另一条蛇进房…</p>');
      invite(s);
      async function poll(){
        const sent=performance.now();
        try{
          const r=await post({action:'sync',code:s.r.code});
          if(session!==s)return;
          s.r=r;
          if(r.b)return prepare(s,sent);
          $('roomHint').textContent='等另一条蛇进房…';
        }catch(e){
          if(session!==s)return;
          $('roomHint').textContent=errors[e.message]||'网络波动，正在重新连接…';
          if(errors[e.message])return;
        }
        clock=setTimeout(poll,650);
      }
      clock=setTimeout(poll,350);
    }
    function prepare(s,sent){
      const r=s.r,live=s.mode==='live',me=r[r.side],other=r[s.peer];
      const g=s.game=new SnakeGame(15,17,r.seed,live?1:2);
      g.playerName=me.name;
      g.race={code:r.code,side:r.side};
      g.start();advance(g,me.moves);
      if(other){
        s.rival=new SnakeGame(15,17,r.seed,live?1:2);
        s.rival.start();
        // Rejoining starts at the current snapshot. Later packets only extend the queue.
        advance(s.rival,other.moves,live||me.done?other.moves.length:g.moves.length);
        if(live)s.playback={step:liveStep,start:0,next:0,score:other.score};
      }
      if(live)applyClaims(s,null);
      if(!live||me.moves.length||r.start<=r.now)return launch(s);
      const at=performance.now()+r.start-r.now-Math.min(600,(performance.now()-sent)/2);
      panel('room','实时联机','返回首页','<p class="big" id="pair"></p><b id="countdown"></b><p class="big">同屏抢医药费，抢到加 5 分！</p>');
      $('pair').textContent=me.name+'　VS　'+other.name;
      function countdown(){
        const left=at-performance.now();
        if(left<=0)return launch(s);
        $('countdown').textContent=Math.ceil(left/1000);
        clock=setTimeout(countdown,Math.min(left,80));
      }
      countdown();
    }
    function ai(){
      clear();unlock();
      const g=portrait.matches?new SnakeGame(15,17):new SnakeGame(24,14);
      const rival=new SnakeGame(g.cols,g.rows,g.seed);
      g.start();rival.start();
      launch(session={mode:'ai',game:g,rival});
    }
    function launch(s){
      $('rival').hidden=$('matchLabels').hidden=!s.rival;
      $('cabinet').classList.toggle('paired',!!s.rival);
      labels(s);
      begin(s.game);
      if(s.r)schedule(s);
    }
    function labels(s){
      if(!s.rival)return;
      const peer=s.mode==='live'?s.r[s.peer]:null;
      const done=peer?peer.done:['over','won'].includes(s.rival.state);
      const left='你 · '+s.game.score+' 分';
      const right=(s.mode==='ai'?'AI 建筑师':s.r[s.peer].name.slice(0,6))+' · '+(peer?.score??s.rival.score)+(done?' 分 已结束':s.mode==='async'?' 分 回放':' 分');
      if($('leftLabel').textContent!==left)$('leftLabel').textContent=left;
      if($('rightLabel').textContent!==right)$('rightLabel').textContent=right;
    }
    function applyClaims(s,previous){
      const {claims,side}=s.r;
      const owners=Object.values(claims);
      award(s.game,owners.filter(x=>x===side).length);
      award(s.rival,owners.filter(x=>x===s.peer).length);
      if(previous)for(const [wave,owner] of Object.entries(claims)){
        if(!previous[wave])notify(owner===side);
      }
    }
    function bonus(g){
      const s=session;
      if(!s||s.mode!=='live'||g!==s.game)return g.bonus;
      const b=SnakeGame.raceTarget(g.seed,g.moves.length);
      return b&&!s.r.claims[b.wave]?b:null;
    }
    function schedule(s){
      if(s!==session || !s.r)return;
      clearTimeout(clock);
      const waiting=s.r[s.r.side].done;
      if(waiting && s.r[s.peer]?.done)return;
      if(waiting && s.r.now-s.r[s.r.side].time>180000)return;
      // Measure from dispatch, not receipt. Stay serial even on slow networks.
      let delay=waiting?8500:2400;
      if(s.mode==='live'){
        const elapsed=performance.now()-(s.sent??performance.now());
        delay=waiting?1100:Math.max(80,2*liveStep-elapsed);
        if(s.failures)delay=Math.max(delay,Math.min(4000,500*2**(s.failures-1)));
      }
      clock=setTimeout(()=>sync(s),delay);
    }
    // Serialize updates so a slow reply can never roll back a claim or a move.
    function sync(s){
      if(session!==s)return Promise.resolve();
      if(s.pending){s.again=true;return s.pending;}
      clearTimeout(clock);
      s.pending=(async()=>{
        do {
          s.again=false;
          try{
            s.sent=performance.now();
            const moves=s.game.moves===s.r[s.r.side].moves?undefined:s.game.moves;
            const r=await post({action:'sync',code:s.r.code,moves});
            if(session!==s)return;
            // Never rewind a verified prefix after a stale read or a retry.
            if(s.mode==='live' && (!r[s.peer].moves.startsWith(s.r[s.peer].moves) ||
                !r[r.side].moves.startsWith(s.r[r.side].moves)))continue;
            const previous=s.r.claims;
            s.r=r;s.error='';s.failures=0;
            if(s.mode==='live'){
              s.playback.score=r[s.peer].score;
              applyClaims(s,previous);
              labels(s);
            }
          }catch(e){
            if(session!==s)return;
            s.failures=(s.failures||0)+1;
            s.error=errors[e.message]||'正在重新同步…';
            if(s.mode==='live')$('rightLabel').textContent=s.error;
            if(errors[e.message])s.stop=true;
          }
          summary();
        }while(s.again&&!s.stop);
      })().finally(()=>{s.pending=null;if(!s.stop)schedule(s);});
      return s.pending;
    }
    function tick(previous){
      const s=session;
      if(!s)return;
      if(s.mode==='ai'&&s.rival.state==='playing'){
        s.rival.turn(Architect.turn(s.rival));s.rival.step();
      }
      if(s.mode==='async'&&s.rival)advance(s.rival,s.r[s.peer].moves,s.game.moves.length);
      if(s.mode==='live'&&previous&&s.game.state!=='over'){
        const head=s.game.snake[0];
        if(previous.x===head.x&&previous.y===head.y)sync(s);
      }
      labels(s);
    }
    function draw(now,reduced){
      const s=session;
      if(!s?.rival)return;
      if(s.playback){
        // The accepted string is the queue. Its cursor is the simulated opponent's
        // move count, so overlapping responses cannot replay a turn twice.
        const p=s.playback,moves=s.r[s.peer].moves,cursor=s.rival.moves.length;
        if(cursor<moves.length && now>=p.next){
          // Carry sub-frame drift, but never skip turns to catch up after a stall.
          p.start=p.next && now-p.next<=32?p.next:now;
          p.next=p.start+p.step;
          advance(s.rival,moves,cursor+1);
        }
        s.rival.bonus=bonus(s.game);
      }
      paintOpponent($('opponent'),s.rival,now,s.mode==='ai',reduced||s.game.state==='paused',s.playback);
      if(s.playback)s.rival.bonus=null;
    }
    function summary(){
      const s=session,node=$('matchResult');
      if(!s||!node)return;
      const friend=s.mode==='ai'?{name:'AI 建筑师',done:true,score:s.rival.score}:s.r[s.peer];
      const own=s.game.score;
      if(s.r&&!s.r[s.r.side].done){
        node.textContent=s.error||'正在确认本局成绩…';
        return;
      }
      if(!friend){
        node.textContent='挑战已生成 · 7 天内邀请好友应战';
        if($('invite').hidden)invite(s);
        return;
      }
      $('invite').hidden=true;
      const title=friend.done?own>friend.score?'你赢了！':own===friend.score?'平局':'惜败！':s.error||'对手还在跑';
      node.textContent=title+'　你 '+own+' ∶ '+friend.score+' '+friend.name;
    }
    // Only submit a score after the server has the final move. Reopening a
    // locally saved result also retries a final sync lost to a closed tab.
    async function confirmRoom(g){
      const {code,side}=g.race;
      const s=session?.game===g?session:null;
      let r;
      if(s){
        if(!s.r[side].done&&!s.stop)await sync(s);
        if(!s.r[side].done)throw new Error(s.error&&!s.failures?s.error:'房间还没确认成绩，请稍后点「重试上榜」。');
        r=s.r;
      }else{
        try{r=await post({action:'sync',code,moves:g.moves});}
        catch(e){throw new Error(errors[e.message]||'房间暂时连不上，请联网后重试。');}
      }
      if(r.side!==side||!r[side]?.done||r[side].moves!==g.moves||r[side].score!==g.score)
        throw new Error('房间成绩已更新。请从对战大厅重进原房间查看。');
      return key;
    }
    return {open,clear,ai,bonus,tick,draw,summary,restore,confirmRoom,
      get live(){return session?.mode==='live';},
      get online(){return !!session?.r;},
      get active(){return !!session;},
      finish(){if(session?.r)return sync(session);},
    };
  };
})();
