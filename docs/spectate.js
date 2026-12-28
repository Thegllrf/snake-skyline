(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const endpoint='https://snake-skyline-scores.handymedal256.chatgpt.site/api/spectate';
  const chat={go:'加油！',wow:'好操作！',turn:'神走位！',grad:'稳毕业！'};
  const gifts={flower:'🌹 鲜花',hat:'🎓 学位帽',tower:'🏙️ 摩天楼'};
  let channel='',last=0;
  function clear(){
    for(const n of document.querySelectorAll('.cheerTrack'))n.remove();
    channel='';last=0;
  }
  // The same ephemeral reactions arrive in player syncs and audience snapshots.
  function receive(room,container){
    const id=room.code+':'+room.round;
    if(id!==channel){clear();channel=id;}
    if(!room.cheers?.length)return;
    container ||= $('curtain').hidden?$('arena'):$('curtain');
    for(const {kind,at} of room.cheers){
      if(at<=last || (!Object.hasOwn(chat,kind) && !Object.hasOwn(gifts,kind)))continue;
      last=at;
      let track=container.querySelector('.cheerTrack');
      if(!track){
        track=document.createElement('div');
        track.className='cheerTrack';track.setAttribute('aria-hidden','true');
        container.append(track);
      }
      if(track.childElementCount>=3)track.firstElementChild.remove();
      const tag=document.createElement('span');
      tag.textContent=gifts[kind]?'观众送出 '+gifts[kind]:'观众 · '+chat[kind];
      tag.className=gifts[kind]?'cheerGift':'cheerText';
      tag.style.top=(4+28*(Number(track.dataset.lane)||0))+'px';
      track.dataset.lane=((Number(track.dataset.lane)||0)+1)%3;
      track.append(tag);
      setTimeout(()=>tag.remove(),3050);
    }
  }

  const cell=n=>({x:n%15,y:Math.floor(n/15)});
  // A viewer gets only the current cells. Consecutive head positions still on
  // the snake give an exact sequence of turns between neighboring snapshots.
  function render(scene,canvas,view,bonus,now,reduced){
    let g=scene.game;
    const gap=view.tick-(g?.moves.length??0);
    if(!g || reduced || gap>Math.min(6,view.cells.length) || gap<0){
      g=scene.game={cols:15,rows:17,moves:{length:view.tick},snake:view.cells.map(cell),
        dir:view.dir,food:view.food,state:'playing'};
      scene.clock={start:now,step:180};
      scene.next=now;
    }else if(gap>0 && now>=scene.next){
      const head=cell(view.cells[gap-1]),old=g.snake[0];
      if(Math.abs(head.x-old.x)+Math.abs(head.y-old.y)!==1){
        scene.game=null;
        return render(scene,canvas,view,bonus,now,reduced);
      }
      g.dir=head.x===old.x?(head.y<old.y?'up':'down'):(head.x<old.x?'left':'right');
      g.snake.unshift(head);
      if(g.food && g.food.x===head.x && g.food.y===head.y)g.food=null;
      else g.snake.pop();
      g.moves.length++;
      if(gap===1){g.snake=view.cells.map(cell);g.food=view.food;}
      const clock=scene.clock;
      clock.start=now-scene.next<36?scene.next:now;
      clock.step=gap>4?145:180;
      scene.next=clock.start+clock.step;
    }
    g.bonus=bonus;
    g.score=scene.clock.score=view.score;
    if(view.done && g.moves.length===view.tick && now>=scene.next)g.state='over';
    window.paintOpponent(canvas,g,now,false,reduced,scene.clock);
  }

  function open(panel,key){
    let page=0,timer,frame,cooldown;
    const requests=new Set();
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    function stopPainting(){
      cancelAnimationFrame(frame);
      frame=null;
    }
    function stop(){
      page++;
      clearTimeout(timer);clearTimeout(cooldown);stopPainting();
      for(const controller of requests)controller.abort();
      clear();
    }
    async function post(data){
      const controller=new AbortController();
      requests.add(controller);
      const cutoff=setTimeout(()=>controller.abort(),5200);
      try{
        const res=await fetch(endpoint,{method:'POST',body:JSON.stringify(data),
          credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
        const payload=await res.json();
        if(!res.ok)throw Error(payload.error);
        return payload;
      }finally{clearTimeout(cutoff);requests.delete(controller);}
    }
    function directory(){
      stop();
      const token=page;
      panel('spectate','观战大厅','返回大厅',
        '<div class="standBar"><span>正在进行的公开对战</span><button id="standRefresh">刷新</button></div>'+
        '<div id="standList" aria-live="polite">正在找比赛…</div>'+
        '<div class="standHint">只展示双方可观战的无密码公开房。观众可以发快捷弹幕和免费虚拟礼物。</div>');
      const list=$('standList'),refresh=$('standRefresh');
      let signature='';
      async function load(){
        if(page!==token||!list.isConnected)return;
        clearTimeout(timer);
        if(document.hidden){timer=setTimeout(load,3500);return;}
        refresh.disabled=true;
        try{
          const {rooms}=await post({action:'list'});
          if(page!==token)return;
          if(JSON.stringify(rooms)===signature)return;
          signature=JSON.stringify(rooms);
          list.replaceChildren();
          if(!rooms.length)list.textContent='暂无比赛，等一场公开对战开局吧。';
          for(const r of rooms){
            const row=document.createElement('button'),title=document.createElement('bdi');
            const matchup=document.createElement('small'),label=document.createElement('span');
            row.dataset.watch=r.code;
            title.textContent=r.title;
            matchup.textContent=r.aname+' '+r.ascore+' ∶ '+r.bscore+' '+r.bname;
            label.textContent='观战 →';
            row.append(title,matchup,label);
            row.onclick=()=>watch(r.code);
            list.append(row);
          }
        }catch{
          signature='';
          list.textContent='暂时连不上观战大厅，点刷新重试。';
        }finally{
          refresh.disabled=false;
          if(page===token)timer=setTimeout(load,3500);
        }
      }
      refresh.onclick=load;
      load();
    }

    function watch(code){
      stop();
      const token=page;
      panel('spectate','现场观战','返回大厅',
        '<div class="standBar"><bdi id="standTitle">正在入场…</bdi><button id="standBack">换一场</button></div>'+
        '<div id="standPair">'+['a','b'].map(p=>'<figure><figcaption id="standName'+p+'"></figcaption>'+
          '<canvas id="standBoard'+p+'" aria-label="棋盘 '+p.toUpperCase()+'"></canvas></figure>').join('')+'</div>'+
        '<div id="standScore" role="status">正在同步比分…</div>'+
        '<fieldset id="standSend" disabled><legend>快捷弹幕</legend><div id="standChat"></div>'+
        '<div class="giftLabel">免费虚拟礼物</div><div id="standGifts"></div></fieldset>'+
        '<div id="standNote" role="status" class="standHint">只看比赛，不占玩家席位。每 3 秒可发送一次。</div>');
      const pair=$('standPair'),score=$('standScore'),send=$('standSend'),note=$('standNote');
      $('standBack').onclick=directory;
      let r,scenes={},lastPaint=0,locked=false,done=false,offline=false;
      function paint(now){
        if(page!==token || !pair.isConnected)return;
        if(r && (reduced.matches || now-lastPaint>=30) && !document.hidden){
          lastPaint=now;
          for(const p of ['a','b'])render(scenes[p],$('standBoard'+p),r[p],r.bonus,now,reduced.matches);
        }
        frame=done || reduced.matches?null:requestAnimationFrame(paint);
      }
      async function cheer(kind){
        if(!r || locked || done || offline)return;
        locked=send.disabled=true;
        const round=r.round;
        note.textContent='发送中…';
        try{
          const result=await post({action:'cheer',code,round,key,kind});
          if(page!==token||r.round!==round)return;
          receive({code,round,cheers:result.cheers},pair);
          note.textContent=(gifts[kind]||chat[kind])+' 已发送，3 秒后可以再发。';
        }catch(e){
          if(page!==token||r.round!==round)return;
          note.textContent=e.message==='slow'?'看台太热闹啦，稍等再发。':
            e.message==='playing'?'本场选手不能给自己发弹幕。':'没发出去，请稍后重试。';
        }finally{
          if(page===token && r.round===round)cooldown=setTimeout(()=>{
            locked=false;send.disabled=done||offline;
            note.textContent='只看比赛，不占玩家席位。每 3 秒可发送一次。';
          },3000);
        }
      }
      for(const [container,items] of [[$('standChat'),chat],[$('standGifts'),gifts]]){
        for(const [kind,label] of Object.entries(items)){
          const button=document.createElement('button');
          button.textContent=label;button.dataset.cheer=kind;
          button.onclick=()=>cheer(kind);container.append(button);
        }
      }
      async function poll(){
        if(page!==token || !pair.isConnected)return;
        if(document.hidden){timer=setTimeout(poll,1500);return;}
        const sent=performance.now();
        let delay;
        try{
          const next=await post({action:'watch',code});
          if(page!==token)return;
          if(r?.round!==next.round){
            clearTimeout(cooldown);locked=false;
            scenes={a:{},b:{}};
            note.textContent='只看比赛，不占玩家席位。每 3 秒可发送一次。';
          }
          r=next;offline=false;
          const title=r.title+' · 第 '+r.round+' 局';
          if($('standTitle').textContent!==title)$('standTitle').textContent=title;
          for(const id of ['a','b']){
            const name=$('standName'+id);
            const text=r[id].name+' · '+r[id].score+' 分'+(r[id].done?' 已结束':'');
            if(name.textContent!==text)name.textContent=text;
          }
          done=r.a.done&&r.b.done;
          send.disabled=done||locked;
          const count=Math.ceil((r.start-r.now)/1000);
          const verdict=r.a.score===r.b.score?'平局':(r.a.score>r.b.score?r.a.name:r.b.name)+' 胜';
          const status=done?verdict+' · 等待原房再战':count>0?'开赛倒计时 '+count+' 秒':'正在直播 · '+r.a.score+' ∶ '+r.b.score;
          if(score.textContent!==status)score.textContent=status;
          receive(r,pair);
          if(done){
            stopPainting();
            for(const id of ['a','b'])render(scenes[id],$('standBoard'+id),r[id],null,performance.now(),true);
          }else if(frame==null){
            frame=requestAnimationFrame(paint);
          }
          delay=done?1900:Math.max(170,590-(performance.now()-sent));
        }catch(e){
          if(page!==token)return;
          stopPainting();
          offline=send.disabled=true;
          if(e.message==='missing'){
            done=true;
            score.textContent='本场已散场，换一场看看吧。';
            return;
          }
          score.textContent='信号不稳，正在重新连接…';
          delay=1450;
        }
        timer=setTimeout(poll,delay);
      }
      poll();
    }
    directory();
    return stop;
  }
  window.Stands={open,receive,clear};
})();
