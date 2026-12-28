(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const modes={
    invert:['反向操作','吃紫色 ↔，对手方向颠倒 3 秒。'],
    copy:['论文查重','踩对方的路线超过总步数 25% 时，每累计 3 格扣 2 分。'],
    four:['四人混战','四人同盘抢包，追到老奶奶多拿 5 分。'],
    team:['双人联合培养','两人养一条蛇。房主管上下，队友管左右。']
  };
  const colors=['#8bffce','#ff99b7','#ffe357','#81dbff'];
  const keymap={ArrowUp:'u',KeyW:'u',ArrowDown:'d',KeyS:'d',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r'};
  window.makeArena=({panel,read,save,duel,studio})=>{
    let stop=()=>{};
    const request=fields=>studio.post('club',fields);
    function open(code=''){
      stop();duel.clear();
      panel('arena','特别对战','返回对战大厅',`
        <div id="party"><input id="partyName" aria-label="玩家 ID" maxlength="12" placeholder="玩家 ID">
        <form class="fields" id="partyJoin"><input id="partyCode" aria-label="特别对战房号" placeholder="特别对战房号" maxlength="8"><button>加入</button></form>
        <div id="partyHint" role="status"></div>
        <small>选择玩法创建邀请房 · 不计 Elo · 房间保留两小时</small>
        <div id="games"></div>
        <button id="ghostBtn">悬赏挑战　挑战榜上玩家的回放 →</button></div>`);
      const root=$('party'),hint=$('partyHint'),name=$('partyName');
      name.value=read('roomName',read('nickname',''))||'蛇同学'+Math.floor(Math.random()*900+100);
      $('partyCode').value=code||read('lastParty','');
      async function connect(op,mode){
        for(const b of root.querySelectorAll('button'))b.disabled=true;
        hint.textContent='连接中…';
        try{
          const r=await request({op,mode,name:name.value,code:$('partyCode').value.trim().toUpperCase()});
          if(!root.isConnected)return;
          save('lastParty',r.code);save('roomName',r.names[r.seat]);room(r);
        }catch(e){
          hint.textContent=e.message;
          for(const b of root.querySelectorAll('button'))b.disabled=false;
        }
      }
      for(const [id,[title,rule]] of Object.entries(modes)){
        const b=document.createElement('button');b.dataset.party=id;
        b.innerHTML='<b>'+title+'</b><small>'+rule+'</small>';
        b.onclick=()=>connect('create',id);$('games').append(b);
      }
      $('partyJoin').onsubmit=e=>{e.preventDefault();connect('join');};
      $('ghostBtn').onclick=studio.ghosts;
    }
    function room(initial){
      stop();
      const {seat,mode,code}=initial,team=mode==='team';
      panel('club',modes[mode][0],'退出到特别对战',`
        <div id="club"><div id="invite"><b id="roomCode"></b><button id="copyParty">复制邀请链接</button></div>
        <div id="partySeats"></div><div id="clubStatus" role="status"></div>
        <canvas id="clubBoard" width="570" height="570" hidden aria-label="特别对战棋盘"></canvas>
        <div id="clubPad" hidden><button data-turn="l">◀</button><button data-turn="u">▲</button>
        <button data-turn="r">▶</button><button data-turn="d">▼</button></div>
        <button id="clubReady" class="primary">准备</button>
        <small id="clubRule"></small></div>`);
      const root=$('club'),board=$('clubBoard'),c=board.getContext('2d'),status=$('clubStatus'),ready=$('clubReady');
      let r=initial,timer,pending=false,input=[],vote,closed=false,failures=0;
      let readyRequest,mayBeReady=initial.ready[seat],drawnRound,drawnTick;
      $('roomCode').textContent=code;
      $('copyParty').onclick=async()=>{
        const url=location.origin+location.pathname+'?v=14#club='+code;
        try{await navigator.clipboard.writeText(url);if(!closed)$('copyParty').textContent='已复制';}
        catch{if(!closed)prompt('复制特别对战链接',url);}
      };
      const controls=team?(seat?'你管左右':'你管上下'):'你是 '+(seat+1)+' 号';
      $('clubRule').textContent=modes[mode][1]+(team?' 合作坚持 90 秒。':' 最后存活者胜，90 秒时按存活者分数决胜。');
      const ok=dir=>!team||('ud'.includes(dir)?0:1)===seat;
      function turn(dir){
        if(closed||!root.isConnected||!r.game||r.game.ended||!ok(dir)||r.game.snakes[team?0:seat].dead)return;
        if(input.length>=2||input.at(-1)===dir)return;
        input.push(dir);pump();
      }
      function key(e){
        if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
        if(e.code in keymap){e.preventDefault();if(!e.repeat)turn(keymap[e.code]);}
      }
      function visibility(){
        if(document.hidden){
          clearTimeout(timer);input.length=0;pointer=null;
        }else pump();
      }
      document.addEventListener('keydown',key);
      document.addEventListener('visibilitychange',visibility);
      window.addEventListener('online',pump);
      stop=()=>{
        if(closed)return;
        closed=true;stop=()=>{};
        clearTimeout(timer);
        document.removeEventListener('keydown',key);
        document.removeEventListener('visibilitychange',visibility);
        window.removeEventListener('online',pump);
        // A vote dispatched just before leaving must land before its cancellation.
        if(mayBeReady){
          const round=r.game?.starts||0;
          const cancel=()=>request({op:'vote',code,round,ready:false}).catch(()=>{});
          if(readyRequest)readyRequest.then(cancel,cancel);else cancel();
        }
      };
      for(const b of root.querySelectorAll('[data-turn]')){
        b.disabled=!ok(b.dataset.turn);
        b.onpointerdown=e=>{e.preventDefault();turn(b.dataset.turn);};
        b.onclick=e=>{if(!e.detail)turn(b.dataset.turn);};
      }
      let pointer;
      board.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0)return;
        board.setPointerCapture(e.pointerId);
        pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
      };
      board.onpointermove=e=>{
        if(pointer?.id!==e.pointerId)return;
        const x=e.clientX-pointer.x,y=e.clientY-pointer.y;
        if(Math.max(Math.abs(x),Math.abs(y))>11){
          const dir=Math.abs(x)>Math.abs(y)?x>0?'r':'l':y>0?'d':'u';
          if(dir!==pointer.dir)turn(dir);
          pointer.dir=dir;pointer.x=e.clientX;pointer.y=e.clientY;
        }
      };
      board.onlostpointercapture=board.onpointerup=board.onpointercancel=e=>{
        if(pointer?.id===e.pointerId)pointer=null;
      };
      ready.onclick=()=>{ready.disabled=true;vote=!r.ready[seat];pump();};
      function draw(g){
        c.fillStyle='#111539';c.fillRect(0,0,570,570);c.strokeStyle='#2b3155';
        for(let a=0;a<570;a+=30)for(let b=0;b<570;b+=30)c.strokeRect(a,b,30,30);
        function tile(id,color,t='',inset=1){
          const x=(id%19)*30,y=Math.floor(id/19)*30;
          c.fillStyle=color;c.fillRect(x+inset,y+inset,30-2*inset,30-2*inset);
          if(t){c.font='900 22px system-ui';c.textAlign='center';c.fillStyle='#191643';c.fillText(t,x+15,y+23,28);}
        }
        for(const [at,i] of Object.entries(g.trail))tile(+at,colors[i]+'45','',3);
        for(const it of g.items){
          if(it.kind==='bag')Art.food(c,it.at%19*30+15,Math.floor(it.at/19)*30+15,30,'LV');
          else if(it.kind==='granny')drawGrandma(c,it.at%19*30+15,Math.floor(it.at/19)*30+15,35,performance.now(),1);
          else tile(it.at,'#da9dff','↔');
        }
        g.snakes.forEach((s,i)=>s.body.forEach((at,j)=>tile(at,j?colors[i]:g.tick<s.flip?'#cf9aff':'#fff',j?'':String(i+1),j?2:0)));
      }
      function paint(){
        const g=r.game,live=g&&!g.ended,players=$('partySeats');
        $('invite').hidden=!!live;board.hidden=!live;$('clubPad').hidden=!live;
        ready.hidden=!!live;ready.disabled=vote!==undefined;
        ready.textContent=r.ready[seat]?'取消准备':g?'原房再战':'准备';
        for(let i=0;i<r.capacity;i++){
          const s=g?.snakes[team?0:i];
          let b=players.children[i];
          if(!b){
            b=document.createElement('div');
            b.style.background=colors[i];
            players.append(b);
          }
          const text=(i===seat?'你 · ':'')+(i+1)+' '+(r.names[i]||'空席')+
            (s?' '+s.score+'分'+(s.dead?' ×':''):'')+(!live&&r.ready[i]?' ✓':'');
          if(text!==b.textContent)b.textContent=text;
        }
        if(!g){status.textContent=controls+' · 全员准备后开局';return;}
        const own=g.snakes[team?0:seat];
        if(g.ended){
          const remaining=g.snakes.filter(s=>!s.dead);
          const best=Math.max(...remaining.map(s=>s.score));
          const winners=g.snakes.flatMap((s,i)=>!s.dead&&s.score===best?[i+1]:[]);
          status.textContent=team?(own.dead?'联合培养延期':'联合培养毕业')+' · '+own.score+' 分':
            (winners.length?winners.join('、')+' 号获胜':'同归于尽，平局')+(own.penalty?' · 查重扣 '+own.penalty+' 分':'');
          return;
        }
        if(drawnRound!==g.starts||drawnTick!==g.tick){
          draw(g);drawnRound=g.starts;drawnTick=g.tick;
        }
        status.textContent=controls+' · '+(g.starts>r.now?Math.ceil((g.starts-r.now)/1000)+' 秒后开始':
          own.dead?'已淘汰 · 观战中':g.tick<own.flip?'方向反转！'+((own.flip-g.tick)*.3).toFixed(1)+' 秒':
          mode==='copy'?'查重 '+Math.round(own.cross/Math.max(1,g.tick)*100)+'% · 已扣 '+own.penalty+' 分':'剩余 '+Math.ceil((300-g.tick)*.3)+' 秒');
      }
      async function pump(){
        if(closed||!root.isConnected||pending||document.hidden)return;
        pending=true;clearTimeout(timer);
        const command=vote!==undefined?{op:'vote',ready:vote}:input.length?{op:'turn',dir:input.shift()}:{op:'poll'};
        vote=undefined;
        try{
          const response=request({code,round:r.game?.starts||0,...command});
          if(command.ready){readyRequest=response;mayBeReady=true;}
          const next=await response;
          if(closed||!root.isConnected)return;
          mayBeReady=next.ready[seat];failures=0;
          if(next.game?.ended||next.game?.starts!==r.game?.starts){
            input.length=0;pointer=null;
            if(!next.game?.ended)vote=undefined;
          }
          r=next;paint();
        }catch(e){
          if(closed||!root.isConnected)return;
          status.textContent=e.message;ready.disabled=vote!==undefined;
          if(e.message.includes('过期')){ready.disabled=true;mayBeReady=false;stop();return;}
          // Don't deliver a stale gesture after a reconnect.
          input.length=0;failures++;
        }finally{
          readyRequest=null;pending=false;
        }
        if(document.hidden)return;
        const delay=failures?Math.min(3200,400*2**(failures-1)):
          r.game&&!r.game.ended?150:r.ready[seat]?700:1400;
        timer=setTimeout(pump,input.length||vote!==undefined?0:delay);
      }
      paint();timer=setTimeout(pump,400);
    }
    return {open,stop:()=>stop()};
  };
})();
