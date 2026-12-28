(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const endpoint='https://snake-skyline-scores.handymedal256.chatgpt.site/api/rooms';
  const base='https://thegllrf.github.io/snake-skyline/?v=17';
  const tier=n=>window.Academy?' · '+window.Academy.tier(n):'';
  const directions={u:'up',d:'down',r:'right',l:'left'};
  const liveStep=180;
  const errors={invalid:'请填 8 位房号。',name:'昵称用 1–12 个字，以文字或数字开头。',
    title:'房间名最多 16 字。',passwordLength:'房间密码请填 4–24 个字符。',
    password:'房间已上锁，请输入密码。',wrongPassword:'密码不正确，请再试一次。',locked:'尝试次数较多，请等 30 秒再试。',
    offline:'房主已离开，换个房间试试。',missing:'房间不存在或已过期。',full:'这个房间已经满员。',waiting:'房主还没跑完，等一会再来。',
    replay:'记录和服务器不一致，请从大厅重进房间。'};
  const opposite=s=>s==='a'?'b':'a';
  const reason=p=>p?.forfeit==='resign'?'认输':p?.forfeit==='timeout'?'超时':'';
  function countdownFor(r,p){
    if(!p?.deadline||p.done)return '';
    const sec=Math.max(0,Math.ceil((p.deadline-r.now)/1000));
    return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
  }
  function waitingFor(r,p){
    const left=countdownFor(r,p);
    return left&&r.now-Math.max(r.start,p.time)>5000?'对手暂停或断线 · '+left+' 后判负':'对手还在跑';
  }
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
    let session=null,epoch=0,clock,leaveStands,lastRating;
    function clear(){
      leaveStands?.();leaveStands=null;
      window.Stands?.clear();
      const old=session;
      if(old?.waiting&&old.mode==='live'){
        if(old.r.start===null)leaveLobby(old.r);
        else if(old.r[old.r.side].ready||old.voting){
          post({action:'rematch',code:old.r.code,round:old.r.round,ready:false}).catch(()=>{});
        }
      }
      epoch++;clearTimeout(clock);session=null;
      $('cabinet').classList.remove('paired');
      $('rival').hidden=$('matchLabels').hidden=true;
    }
    function leaveLobby(r){
      post({action:'leave',code:r.code,round:r.round}).catch(()=>{});
    }
    async function post(fields){
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5500);
      try{
        const response=await fetch(endpoint,{method:'POST',body:JSON.stringify({...fields,key}),
          keepalive:fields.action==='leave',signal:controller.signal,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
        const r=await response.json();
        if(!response.ok)throw new Error(r.error);
        const rating=r.ratings?.[r.side]?.rating;
        if(Number.isFinite(rating)&&lastRating!==rating&&window.Academy){
          window.Academy.rating(rating);lastRating=rating;
        }
        return r;
      } finally {clearTimeout(timeout);}
    }
    function open(code=''){
      clear();
      const id=epoch,last=read('lastRoom',null),offline=location.protocol==='file:';
      panel('lobby','对战大厅','返回首页',`
        <div id="lobby">
          ${offline?'<p>好友联机请前往 <a href="'+base+'#battle">在线大厅</a>。</p>':`
          <div class="fields lobbyTop">
            <input id="roomName" aria-label="你的玩家 ID" autocomplete="off" maxlength="12" placeholder="玩家 ID，最多 12 字">
            <button id="quickMatch" data-directory disabled>快速匹配</button>
          </div>
          <label class="roomWear"><input id="showBadge" type="checkbox"><span id="badgeText"></span></label>
          <div class="roomTip" data-directory>快速匹配会加入或创建无密码的公开房，其他人可观战、发弹幕和送免费礼物。</div>
          <div class="zoneLabel" data-directory><span>公开房间</span><button id="reloadRooms" class="plain">刷新</button>
            <button id="watchLive"><i></i> 观战大厅</button></div>
          <div data-directory id="roomList" aria-live="polite">正在找对手…</div>
          <form class="fields" id="joinForm">
            <input id="joinCode" aria-label="房号" placeholder="输入 8 位房号" autocomplete="off" autocapitalize="characters" maxlength="8">
            <input id="joinPassword" aria-label="入房密码" type="password" placeholder="入房密码" autocomplete="off" maxlength="24" hidden>
            <button id="joinRoom" type="submit">加入房间</button>
          </form>
          <div id="roomHint" role="status"></div>
          <div class="zoneLabel" data-directory><span>创建实时房</span><small>房间名和密码均可选</small></div>
          <div class="fields" data-directory>
            <input id="roomTitle" aria-label="房间名" placeholder="房间名" maxlength="16" autocomplete="off">
            <input id="roomPassword" aria-label="房间密码" type="password" autocomplete="new-password" placeholder="密码 · 4–24 字" maxlength="24">
          </div>
          <div class="roomTip" id="inviteOnly" hidden>当前支持房号或链接邀请。好友加入后自动倒计时，第二局起双方准备再战。</div>
          <div class="twoModes">
            <button id="createPublic" data-directory disabled>开公开房</button>
            <button id="createLive">开私密房</button>
          </div>
          <div class="roomTip" data-directory>公开房展示房间名和房主 ID，无密码时双方 ID、比分和棋盘可供观战。加锁房、私密房不可观战。请用临时密码。</div>
          ${last?.expires>Date.now()?'<button id="rejoin"></button>':''}`}
          <div class="twoModes">
            <button id="versusAI" class="mode"><span>AI 建筑师<small>训练 ${window.Architect?.episodes??'…'} 局 · 同步比拼</small></span></button>
            ${offline?'':'<button id="createAsync" class="mode"><span>分时挑战<small>先跑一局，再发回放</small></span></button>'}
          </div>
          <button id="extraBattle">特别对战</button>
          ${offline?'':'<div class="roomTip">同房可见双方 ID 和走法。实时房 2 小时，分时房 7 天。上榜另行提交。</div>'}
        </div>`);
      const bot=$('versusAI');
      bot.onclick=ai;
      $('extraBattle').onclick=()=>window.Arena.open();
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
      const worn=window.Academy?.title()||'';
      $('showBadge').disabled=!worn;
      $('badgeText').textContent=worn?'向房内对手展示称号「'+worn+'」':'佩戴成就称号后，可选择向对手展示';
      $('roomName').value=read('roomName',read('nickname',''))||'蛇同学'+Math.floor(Math.random()*900+100);
      $('joinCode').value=code;
      if(code)$('roomHint').textContent='收到邀请！确认昵称后点「加入房间」。';
      let entering=false,listTimer,selected='',listing=0,directory;
      const hint=$('roomHint'),pass=$('joinPassword'),number=$('joinCode'),list=$('roomList');
      const current=()=>id===epoch&&list.isConnected;
      const setBusy=value=>{
        entering=value;
        for(const b of $('lobby').querySelectorAll('button'))b.disabled=value||(b===bot&&!window.Architect);
      };
      // Older servers support invitations and rematches, but ignore passwords.
      function capabilities(available){
        directory=available;
        if(!available)$('roomTitle').value=$('roomPassword').value='';
        for(const node of $('lobby').querySelectorAll('[data-directory]'))node.hidden=!available;
        $('inviteOnly').hidden=available;
        $('createLive').textContent=available?'开私密房':'创建好友房';
        $('quickMatch').disabled=$('createPublic').disabled=!available;
      }
      function showLock(room,fromList){
        number.value=room;
        selected=fromList?room:'';
        pass.hidden=false;
        pass.value='';
        hint.textContent=errors.password;
        pass.focus();
      }
      number.oninput=()=>{selected='';pass.hidden=true;pass.value='';hint.textContent='';};
      async function loadRooms(){
        if(!current()||entering)return;
        const token=++listing;
        clearTimeout(listTimer);
        if(document.hidden){listTimer=setTimeout(loadRooms,1500);return;}
        try{
          const {rooms}=await post({action:'list'});
          if(token!==listing||!current()||entering)return;
          if(!directory)capabilities(true);
          const signature=JSON.stringify(rooms);
          if(signature!==list.dataset.rooms){
            list.dataset.rooms=signature;
            list.replaceChildren();
            if(!rooms.length)list.textContent='暂时没有空房，开一间等对手吧。';
            for(const room of rooms){
              const row=document.createElement('button');
              row.dataset.room=room.code;
              const info=document.createElement('span'),host=document.createElement('small');
              info.textContent=room.title;
              host.textContent='房主 '+room.name+' · 1/2';
              info.append(host);
              const badge=document.createElement('b');
              badge.textContent=room.own?'返回':room.locked?'🔒 密码加入':'加入 →';
              row.append(info,badge);
              row.onclick=()=>room.locked&&!room.own?showLock(room.code,true):enter('join',room.code,true);
              list.append(row);
            }
          }
        }catch(e){
          if(token!==listing||!current())return;
          if(e.message==='invalid')capabilities(false);
          list.dataset.rooms='';list.textContent='暂时连不上大厅，点刷新重试。';
        }finally{
          if(token===listing&&current()&&!entering&&directory!==false)listTimer=setTimeout(loadRooms,5500);
        }
      }
      async function enter(type,invite='',listed=false){
        if(entering||!current())return;
        if(type==='live'&&!directory&&(listed||$('roomTitle').value||$('roomPassword').value)){
          hint.textContent='等待大厅连接后再创建房间。';
          return;
        }
        unlock();setBusy(true);clearTimeout(listTimer);listing++;
        const name=$('roomName').value.trim().normalize('NFKC');
        const badge=$('showBadge').checked?worn:'';
        const join=(room,password='',fromList=false)=>post({action:'join',name,code:room,password,listed:fromList,spectate:true,badge});
        const create=(mode,listed=false,title='',password='')=>post({
          action:'create',mode,name,lobby:mode==='live',listed,title,password,spectate:true,badge
        });
        hint.textContent=type==='quick'?'正在寻找对手…':'正在连接房间…';
        let sent=performance.now();
        try{
          let r;
          if(type==='quick'){
            const {rooms}=await post({action:'list'});
            for(const room of rooms.filter(x=>!x.locked&&!x.own).slice(0,3)){
              if(!current())return;
              sent=performance.now();
              try{r=await join(room.code,'',true);break;}
              catch(e){if(!['full','offline','missing'].includes(e.message))throw e;}
            }
            if(!current())return;
            r||=await create('live',true);
          }else if(type==='join'){
            r=await join(invite,!pass.hidden&&number.value.trim().toUpperCase()===invite?pass.value:'',listed);
          }else if(type==='async'){
            r=await create('async');
          }else{
            r=await create('live',listed,$('roomTitle').value,$('roomPassword').value);
          }
          if(!current()){
            if(r.lobby&&r.mode==='live'&&r.start===null)leaveLobby(r);
            return;
          }
          save('roomName',r[r.side].name);
          save('lastRoom',{code:r.code,expires:r.expires});
          enterRoom(r,sent);
        }catch(e){
          if(!current())return;
          setBusy(false);
          if(!directory)$('quickMatch').disabled=$('createPublic').disabled=true;
          if(e.message==='password'||e.message==='wrongPassword')showLock(invite,listed);
          hint.textContent=errors[e.message]||'暂时连不上房间，请重试。';
          loadRooms();
        }
      }
      $('reloadRooms').onclick=loadRooms;
      $('watchLive').onclick=()=>{
        clearTimeout(listTimer);clear();
        leaveStands=window.Stands.open(panel,key);
      };
      $('quickMatch').onclick=()=>enter('quick');
      $('createPublic').onclick=()=>enter('live','',true);
      $('createLive').onclick=()=>enter('live');
      $('createAsync').onclick=()=>enter('async');
      $('joinForm').onsubmit=e=>{
        e.preventDefault();const value=number.value.trim().toUpperCase();
        enter('join',value,!!selected&&selected===value);
      };
      if($('rejoin')){
        $('rejoin').textContent='返回上次房间 · '+last.code;
        $('rejoin').onclick=()=>enter('join',last.code);
      }
      loadRooms();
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
    function enterRoom(r,sent,requestReady=false){
      clearTimeout(clock);
      const s=session={mode:r.mode,r,peer:opposite(r.side),name:r[r.side].name};
      if(r.mode==='live'&&r.lobby&&r.start===null)return roomLobby(s,false);
      if(r.mode==='live'&&!r.b)return wait(s);
      if(r[r.side].done || (r.mode==='async'&&r.side==='b'&&!r.a.done)){
        return roomLobby(s,requestReady);
      }
      prepare(s,sent);
    }

    // Returning to a finished room shows its seats, never the old end dialog.
    function roomLobby(s,requestReady){
      const {code,round,side}=s.r,live=s.mode==='live';
      const initial=live&&s.r.start===null;
      s.waiting=true;
      panel('rematch',live?(s.r.title||'实时联机'):'分时挑战','退出房间',
        '<div id="invite"></div><div id="roundTitle"></div>'+
        '<div id="seats"><div id="seatA"></div><div id="seatB"></div></div>'+
        '<button id="roomBadge" class="plain" hidden></button><p id="readyHint" role="status"></p><button id="ready">准备再战</button>');
      invite(s);
      const button=$('ready'),hint=$('readyHint');
      const badgeButton=$('roomBadge'),worn=window.Academy?.title()||'';
      let busy=false,queued=requestReady,pendingVote,pendingBadge;
      function paint(){
        const r=s.r,finished=r.a.done&&r.b?.done,me=r[side];
        $('roundTitle').textContent=(live?(r.listed?'公开房':'私密房')+(r.locked?' · 已上锁':r.watchable?' · 可观战':'')+' · ':'')+'第 '+round+' 局'+(finished?' · 已结束':'');
        for(const id of ['a','b']){
          const seat=$(id==='a'?'seatA':'seatB'),p=r[id];
          const name=document.createElement('bdi'),badge=document.createElement('span');
          name.textContent=p?(id===side?'你 · ':'')+p.name:'等待玩家加入';
          const rating=r.ratings?.[id];
          if(p){
            if(p.badge){
              const tag=document.createElement('small');
              tag.className='roomMedal';tag.textContent='✦ '+p.badge;
              name.append(tag);
            }
            const small=document.createElement('small');
            small.textContent=(id==='a'?'房主':'挑战者')+(rating?' · Elo '+rating.rating+tier(rating.rating):'');
            name.append(small);
          }
          badge.textContent=!p?'空席':p.ready?'已准备':initial?'未准备':reason(p)||(p.done?p.score+' 分':!live&&id==='b'&&!r.a.done?'等待回放':'进行中');
          seat.classList.toggle('prepared',!!p?.ready);
          seat.replaceChildren(name,badge);
        }
        badgeButton.hidden=!me.badge&&!worn;
        badgeButton.textContent=me.badge?'隐藏我的称号':'展示「'+worn+'」';
        button.hidden=!initial&&!finished;
        button.disabled=busy;
        button.textContent=me.ready?'取消准备':initial?'准备':'准备再战';
        button.classList.toggle('prepared',me.ready);
        if(initial){
          hint.textContent=me.ready?'你已准备，等待对手。准备保留 2 分钟。':
            !r.b?(r.listed?'房间已公开。可以先准备，也可以复制链接邀请好友。':'把房号或链接发给好友。双方准备后开始。'):
            r[s.peer].ready?'对手已准备，点「准备」开始倒计时。':'双方都准备后开始倒计时。';
          return;
        }
        hint.textContent=!finished ?
          (!me.done?'房主跑完后，你会自动开始挑战回放。':!r.b?'复制链接邀请好友来挑战。':
            live?waitingFor(r,r[s.peer])+'，完赛后再战。':'等对手跑完，再开下一局。'):
          me.ready?(live?'等对手准备，双方就绪后自动倒计时。准备保留 2 分钟。':'等对手准备，下一局依然由房主先跑。'):
          (r[s.peer].ready?'对手已准备！':'双方准备后，')+(live?'倒计时开第 '+(round+1)+' 局。':'下一局房主先跑，好友随后挑战回放。');
        if(me.forfeit||r[s.peer]?.forfeit){
          const why=me.forfeit&&r[s.peer].forfeit?'双方弃赛，不计 Elo':
            me.forfeit?'你已'+reason(me):'对手已'+reason(r[s.peer]);
          hint.textContent=why+'。'+hint.textContent;
        }
      }
      async function refresh(ready,badge){
        if(session!==s)return;
        if(busy){
          if(ready!==undefined){pendingVote=ready;button.disabled=true;}
          if(badge!==undefined)pendingBadge=badge;
          return;
        }
        clearTimeout(clock);
        // A hidden host should not keep an empty public room in quick match.
        if(document.hidden && ready===undefined && badge===undefined && !s.r.b){
          clock=setTimeout(()=>refresh(),1200);
          return;
        }
        busy=true;
        const sent=performance.now();
        if(ready!==undefined){s.voting=ready;button.disabled=true;hint.textContent=ready?'正在准备…':'正在取消准备…';}
        try{
          const r=await post(badge!==undefined?{action:'badge',code,round,badge}:
            ready===undefined?{action:'sync',code,round}:{action:initial?'ready':'rematch',code,round,ready});
          if(session!==s)return;
          s.r=r;
          if(r.round!==round||(initial&&r.start!==null)||(!r[side].done&&r.a.done))return enterRoom(r,sent);
          busy=false;s.voting=false;
          paint();
          if(queued&&r.a.done&&r.b?.done){
            queued=false;
            if(!r[side].ready)return refresh(true);
          }
        }catch(e){
          if(session!==s)return;
          busy=false;button.disabled=false;
          hint.textContent=errors[e.message]||'连接不稳，正在重新同步…';
          if(e.message==='missing'){button.hidden=true;return;}
        }
        if(pendingVote!==undefined){
          const vote=pendingVote;pendingVote=undefined;
          return refresh(vote);
        }
        if(pendingBadge!==undefined){
          const value=pendingBadge;pendingBadge=undefined;
          return refresh(undefined,value);
        }
        clock=setTimeout(()=>refresh(),document.hidden?8000:live&&s.r.b?800:1600);
      }
      s.refresh=refresh;
      button.onclick=()=>{queued=false;refresh(!s.r[side].ready);};
      badgeButton.onclick=()=>refresh(undefined,s.r[side].badge?'':worn);
      paint();
      if(queued&&s.r.a.done&&s.r.b?.done){
        queued=false;
        refresh(true);
      }else clock=setTimeout(()=>refresh(),400);
    }
    function rematch(){
      const s=session;
      if(!s?.r||!s.r[s.r.side].done)return;
      unlock();
      enterRoom(s.newRound||s.r,performance.now(),!s.newRound);
    }
    function prepare(s,sent){
      const r=s.r,live=s.mode==='live',me=r[r.side],other=r[s.peer];
      const g=s.game=new SnakeGame(15,17,r.seed,live?1:2);
      g.playerName=me.name;
      g.race={code:r.code,side:r.side,round:r.round||1};
      g.start();advance(g,me.moves);
      if(other&&(live||r.side==='b')){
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
    function ghost({game:data,name}){
      const target=SnakeGame.verifiedGame(data);
      if(!target || data.race || typeof name!=='string')return false;
      clear();unlock();
      const make=()=>new SnakeGame(target.cols,target.rows,target.seed,target.rules);
      const game=make(),rival=make();
      game.bounty={name,score:target.score};
      game.start();rival.start();
      launch(session={mode:'ghost',game,rival,target});
      return game;
    }
    function launch(s){
      s.launched=true;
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
      const opponent=s.mode==='ai'?'AI 建筑师':(s.game.bounty?.name??s.r[s.peer].name).slice(0,6);
      const right=s.error||(peer?.forfeit?'对手已'+reason(peer):opponent+' · '+(peer?.score??s.rival.score)+(done?' 分 已结束':
        s.mode==='async'||s.mode==='ghost'?' 分 回放':' 分'));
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
      if(s.newRound)return;
      const ended=waiting&&s.r[s.peer]?.done;
      // Measure from dispatch, not receipt. Stay serial even on slow networks.
      let delay=waiting?8500:2400;
      if(s.mode==='live'){
        const elapsed=performance.now()-(s.sent??performance.now());
        delay=waiting||s.game.state==='paused'?1100:Math.max(80,2*liveStep-elapsed);
        if(s.failures)delay=Math.max(delay,Math.min(4000,500*2**(s.failures-1)));
      }
      if(ended)delay=s.mode==='live'?6000:12000;
      if(document.hidden)delay=Math.max(8000,delay);
      clock=setTimeout(()=>sync(s),delay);
    }
    // A background phone can suspend timers. Recheck with the server immediately.
    function refreshSession(){
      const s=session;
      if(document.hidden||!s?.r||s.newRound)return;
      if(s.refresh)s.refresh();
      else if(s.game&&s.launched&&!s.stop)sync(s);
    }
    document.addEventListener?.('visibilitychange',refreshSession);
    window.addEventListener?.('online',refreshSession);
    function pauseHint(s){
      const hint=$('livePauseHint');
      if(!hint||s.resigning)return;
      const left=countdownFor(s.r,s.r[s.r.side]);
      hint.textContent=s.error||(s.r[s.peer].done&&left?'对手已结束，'+left+' 内未继续将判负。':
        '可从原房间继续。对手完赛后，连续 4 分钟未移动将判负。');
    }
    function pauseOptions(){
      const s=session;
      if(s?.mode!=='live'||!s.game||s.r[s.r.side].done)return;
      const hint=document.createElement('p'),button=document.createElement('button');
      hint.id='livePauseHint';button.id='resignRound';button.textContent='本局认输';
      $('panelBody').append(hint,button);pauseHint(s);
      button.onclick=async()=>{
        if(s.resigning||session!==s||!confirm('确认本局认输？本局不能上榜，仍可原房再战。'))return;
        button.disabled=s.resigning=true;
        hint.textContent='正在确认…';
        try{
          const r=await post({action:'resign',code:s.r.code,round:s.r.round});
          if(session===s&&r[s.r.side].done)enterRoom(r,performance.now());
        }catch{
          button.disabled=s.resigning=false;
          hint.textContent='未确认认输。请检查网络，稍后重试。';
        }
      };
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
            const query={action:'sync',code:s.r.code,round:s.r.round||1};
            let r;
            try{r=await post({...query,moves});}
            catch(e){
              // The server may already have closed this seat during an outage.
              // Accept its verdict without replacing a still-active local prefix.
              if(e.message!=='replay'||s.mode!=='live'||moves===undefined||session!==s)throw e;
              r=await post(query);
              if(!r[r.side].forfeit&&(r.round||1)===query.round)throw e;
            }
            if(session!==s)return;
            if(r.round>(s.r.round||1)){
              s.newRound=r;
              s.again=false;summary();return;
            }
            // Never rewind a verified prefix after a stale read or a retry.
            if(s.mode==='live' && (!r[s.peer].moves.startsWith(s.r[s.peer].moves) ||
                !r[r.side].moves.startsWith(s.r[r.side].moves)))continue;
            const previous=s.r.claims;
            s.r=r;s.error='';s.failures=0;
            if(s.mode==='live'){
              if(r[r.side].forfeit&&['playing','paused'].includes(s.game.state)){
                s.game.pause();return enterRoom(r,s.sent);
              }
              s.playback.score=r[s.peer].score;
              if(r[r.side].done&&r[r.side].moves===s.game.moves)s.game.roomConfirmed=true;
              applyClaims(s,previous);
              labels(s);
              if(s.game.state==='paused')pauseHint(s);
              if(r.watchable)window.Stands?.receive(r);
            }
          }catch(e){
            if(session!==s)return;
            s.failures=(s.failures||0)+1;
            s.error=errors[e.message]||'正在重新同步…';
            if(s.mode==='live')$('rightLabel').textContent=s.error;
            if(s.game.state==='paused')pauseHint(s);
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
      if(s.mode==='ghost')advance(s.rival,s.target.moves,s.game.moves.length);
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
      if(s.r){
        const button=$('rematch');
        if(button){
          button.hidden=!s.r[s.peer];
          button.disabled=!s.r[s.r.side].done;
          button.textContent=s.newRound?'进入新一局':'原房再战';
          button.onclick=rematch;
        }
      }
      const friend=s.mode==='ai'?{name:'AI 建筑师',done:true,score:s.rival.score}:
        s.mode==='ghost'?{...s.game.bounty,done:true}:s.r[s.peer];
      const own=s.game.score;
      const fresh=()=>{
        const reload=document.createElement('button');
        reload.id='refreshDuel';reload.textContent='刷新比分';
        reload.onclick=()=>{s.stop=false;reload.disabled=true;sync(s);};
        node.append(reload);
      };
      if(s.r&&!s.r[s.r.side].done){
        node.textContent=s.error||'正在确认本局成绩…';
        if(s.error)fresh();
        return;
      }
      if(!friend){
        node.textContent='挑战已生成 · 7 天内邀请好友应战';
        if($('invite').hidden)invite(s);
        return;
      }
      $('invite').hidden=true;
      const me=s.r?.[s.r.side];
      const title=friend.done?me?.forfeit&&friend.forfeit?'双方弃赛，不计 Elo':
        me?.forfeit?'你已'+reason(me)+'，本局判负':friend.forfeit?'对手'+reason(friend)+'，你赢了！':
        own>friend.score?'你赢了！':own===friend.score?'平局':'惜败！':
        s.error||(s.mode==='live'?waitingFor(s.r,friend):'对手还在跑');
      node.textContent=title+'　你 '+own+' ∶ '+friend.score+' '+friend.name+
        (friend.badge?' · '+friend.badge:'')+
        (friend.ready?' · 对手已准备':'');
      if(!friend.done)fresh();
      const rating=s.r?.ratings?.[s.r.side];
      if(rating&&rating.delta!=null){
        const score=document.createElement('div');
        score.className='eloChange';
        score.textContent='Elo '+rating.rating+' ('+(rating.delta>0?'+':'')+rating.delta+')'+tier(rating.rating);
        node.append(score);
      }
    }
    // Only submit a score after the server has the final move. Reopening a
    // locally saved result also retries a final sync lost to a closed tab.
    async function confirmRoom(g){
      const {code,side}=g.race;
      const s=session?.game===g?session:null;
      let r;
      if(s){
        if(!s.r[side].done&&!s.stop)await sync(s);
        if(session===s&&!s.newRound&&!s.r[side].done)throw new Error(s.error&&!s.failures?s.error:'房间还没确认成绩，请稍后点「重试上榜」。');
        if(s.r[side].done)r=s.r;
      }
      // An explicit submission can outlive the results panel or a rematch.
      if(!r||(r[side].forfeit==='timeout'&&r[side].moves!==g.moves)){
        try{r=await post({action:'sync',code,round:g.race.round||1,moves:g.moves});}
        catch(e){throw new Error(errors[e.message]||'房间暂时连不上，请联网后重试。');}
      }
      const changed='房间成绩已更新。请从对战大厅重进原房间查看。';
      if(r.code!==code||r.seed!==g.seed||(r.round||1)!==(g.race.round||1)||r.side!==side||
          !r[side]?.done||r[side].moves!==g.moves||r.mode!==(g.rules===1?'live':'async'))
        throw new Error(changed);
      // A closed tab can miss the final shared pickup. Never trust a score
      // delta alone. Only the server's claims on this exact replay count.
      if(r.mode==='live'){
        const won=Object.values(r.claims||{}).filter(owner=>owner===side).length;
        if(won<g.bonusCount||r[side].score!==g.score+5*(won-g.bonusCount))throw new Error(changed);
        award(g,won);
      }else if(r[side].score!==g.score)throw new Error(changed);
      g.roomConfirmed=true;
      return key;
    }
    return {open,clear,ai,ghost,bonus,tick,draw,summary,restore,confirmRoom,pauseOptions,
      get live(){return session?.mode==='live';},
      get aiScore(){return session?.mode==='ai'?session.rival.score:null;},
      get online(){return !!session?.r;},
      get active(){return !!session;},
      finish(){
        const s=session;
        if(s?.r)return sync(s);
        if(s?.mode==='ghost' && s.rival!==s.target && ['over','won'].includes(s.game.state)){
          s.rival=s.target;
          labels(s);
          if(s.game.score>s.target.score)window.Academy?.bounty(s.game);
        }
      },
    };
  };
})();
