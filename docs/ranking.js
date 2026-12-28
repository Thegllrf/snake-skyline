(() => {
  'use strict';
  const url = 'https://snake-skyline-scores.handymedal256.chatgpt.site';
  const online = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const errors = {
    name:'昵称请填 1–12 字，以文字或数字开头，不支持表情。',
    replay:'本局回放未通过验证，成绩仍保留在本机。',
    duplicate:'这局已经上过榜了。',
    invalid:'无法提交这局，请重新开始。',
    unavailable:'全球榜暂时连不上，可在「最高 → 结算」重试。'
  };
  const $ = id => document.getElementById(id);
  const matches = name => /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·.-]{0,11}$/u.test(name);
  // Only this browser knows the random key used to update or remove its entry.
  const playerStorage=window.SkylineProfiles?.key('player')??'skyline.player';
  let key;
  try { key = localStorage.getItem(playerStorage); } catch {}
  if (!/^[a-f0-9]{64}$/.test(key || '')) key = null;
  window.addEventListener('storage', e=>{
    if (e.key===playerStorage || e.key===null) key=/^[a-f0-9]{64}$/.test(e.newValue || '')?e.newValue:null;
  });
  function playerKey() {
    if (!key) {
      const id = crypto.getRandomValues(new Uint8Array(32));
      key = Array.from(id,n=>n.toString(16).padStart(2,'0')).join('');
      try { localStorage.setItem(playerStorage, key); } catch {}
    }
    return key;
  }
  async function request(action='',fields={}) {
    const signal = new AbortController();
    const timeout = setTimeout(()=>signal.abort(),action==='submit'?6000:9500);
    try {
      const response = await fetch(url+'/api/scores',{
        method:action?'POST':'GET',credentials:'omit',referrerPolicy:'no-referrer',
        body:action?JSON.stringify({action,key:playerKey(),...fields}):undefined,
        signal:signal.signal, cache:'no-store'
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.rows)) throw new Error(data.error);
      return data;
    } catch(e) {
      const error=new Error(Object.hasOwn(errors,e.message)?errors[e.message]:errors.unavailable);
      error.transient=!Object.hasOwn(errors,e.message)||e.message==='unavailable';
      throw error;
    } finally {clearTimeout(timeout);}
  }
  function create(tag,cls,text) {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  }
  // Compare locally with the owner's best. Never send unpublished moves on look-up.
  async function runId({cols,rows,seed,moves,race}){
    const parts=[cols,rows,seed,moves];
    if(race){
      parts.push(race.code,race.side);
      if(race.round>1)parts.push(race.round);
    }
    const input=new TextEncoder().encode(JSON.stringify(parts));
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',input));
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }

  function connect({panel,showLocal,read,save,confirmRoom}) {
    let drafts = new WeakMap(),withdrawn=0;
    function remember(name,previous){
      if(previous&&read('roomName','')===previous)save('roomName',name);
      if(previous&&name!==previous){drafts=new WeakMap();save('failedEntry',null);}
      save('nickname',name);
      window.SkylineProfiles?.refresh();
    }
    function showGlobal(initial,notice='') {
      if (!online) {
        panel('global','全球排行榜','返回','<p>离线版只记录本机成绩。到网页版玩一局就能留名上榜。</p><p><a href="https://thegllrf.github.io/snake-skyline/" target="_blank" rel="noopener">在线玩</a> · <a href="'+url+'" target="_blank" rel="noopener">查看全球榜</a></p>');
        return;
      }
      panel('global','全球排行榜','返回',
        '<div class="bar"><span id="population">世界前 50</span><button id="reloadBoard">刷新</button><button id="toLocal">本机记录</button></div>'+
        '<div id="myRank" role="status" hidden></div><div id="leaderRows" aria-live="polite"></div>');
      const list=$('leaderRows'), mine=$('myRank'), refresh=$('reloadBoard'), total=$('population');
      if(window.SkylineProfiles){
        const change=create('button','withdraw','换人');
        change.id='switchFromBoard';change.onclick=()=>window.SkylineProfiles.open();
        $('toLocal').after(change);
      }
      $('toLocal').onclick=showLocal;
      async function load(data,notice='') {
        refresh.disabled=true;
        list.replaceChildren(create('p','empty','正在读取全球成绩…'));
        try {
          data ||= await request(key?'me':'');
          if (!list.isConnected) return;
          total.textContent = data.total+' 人 · 前 50';
          mine.hidden=!data.mine && !notice;
          mine.replaceChildren();
          if (data.mine) {
            const me=data.mine;
            const remove=create('button','withdraw','撤榜');
            remove.title='撤下本浏览器的公开成绩';
            remove.onclick=async()=>{
              if (!confirm('撤下昵称、全球成绩和作品图？本机记录会保留。')) return;
              withdrawn++;
              remove.disabled=true;
              refresh.disabled=true;
              try {
                const next=await request('remove');
                if (list.isConnected) load(next,'已撤榜，本机成绩已保留。');
              } catch(e) {
                if (mine.isConnected) mine.replaceChildren(create('span','',e.message));
              } finally {refresh.disabled=false;}
            };
            mine.append(create('span','myStanding',(notice?notice+' · ':'')+me.name+'　#'+me.rank+'　'+me.score+' 分'));
            const rename=create('button','withdraw','改名');
            rename.id='renameMe';
            rename.onclick=()=>{
              const editor=create('form','renameForm','');
              const input=document.createElement('input'),submit=create('button','primary','保存'),cancel=create('button','','取消');
              input.id='newName';input.value=me.name;input.maxLength=12;input.autocomplete='off';
              input.setAttribute('aria-label','全球榜新昵称');
              const feedback=create('span','','只改全球榜昵称和作品署名，保留分数与排名。');
              cancel.type='button';cancel.onclick=()=>load(data);
              editor.append(input,submit,cancel,feedback);mine.replaceChildren(editor);
              input.focus();input.select();
              editor.onsubmit=async e=>{
                e.preventDefault();if(submit.disabled)return;
                const name=input.value.normalize('NFKC').trim(),player=key;
                if(!matches(name)){feedback.textContent=errors.name;input.focus();return;}
                if(!player){feedback.textContent='请刷新榜单后重试。';return;}
                submit.disabled=input.disabled=cancel.disabled=refresh.disabled=true;
                feedback.textContent='正在保存昵称…';
                try{
                  const result=await request('rename',{name});
                  if(key!==player||result.mine?.name!==name)throw new Error('榜单已更新，请刷新后重试。');
                  remember(name,me.name);
                  if(editor.isConnected)load(result,'已改名');
                }catch(err){
                  feedback.textContent=err.message;
                  submit.disabled=input.disabled=cancel.disabled=refresh.disabled=false;
                }
              };
            };
            mine.append(rename);
            if(me.work){
              const view=create('button','withdraw','看作品');
              view.onclick=()=>viewPortfolio(me,url);
              mine.append(view);
            }
            mine.append(remove);
            const choice=document.createElement('select');
            choice.id='boardBadge';choice.setAttribute('aria-label','全球榜展示称号');
            choice.add(new Option('全球榜 · 隐藏称号',''));
            const options=Academy.progress().filter(a=>a.unlocked).map(a=>a.name);
            if(me.badge&&!options.includes(me.badge))options.push(me.badge);
            for(const name of options)choice.add(new Option('称号 · '+name,name));
            choice.value=me.badge||'';
            choice.onchange=async()=>{
              choice.disabled=true;
              try{const response=await request('badge',{badge:choice.value});if(mine.isConnected)load(response);}
              catch{choice.value=me.badge||'';choice.disabled=false;choice.after(create('small','','保存失败，请重试。'));}
            };
            mine.append(choice);
          } else if(notice) mine.textContent=notice;
          list.replaceChildren();
          if (!data.rows.length) list.append(create('p','empty','全球第一，虚位以待。'));
          if (data.rows.length) list.append(create('div','galleryHint','点昵称看最高分作品集'));
          for(const player of data.rows) {
            const row=create('div','leader'+(player.me?' current':''),'');
            const rank=create('span','place',player.rank);
            if (player.rank<=3) rank.classList.add('medal'+player.rank);
            const name=create('bdi','nickname',player.name);
            if (player.score>=10) {
              const hat = $('goal').closest('.milestone').querySelector('svg').cloneNode(true);
              hat.setAttribute('aria-label','已毕业'); name.append(hat);
            }
            const open=create('button','playerWork','');
            open.append(name);
            if(player.badge){
              const block=create('span','rankAuthor','');
              block.append(name,create('small','rankBadge',player.badge));
              open.append(block);
            }
            open.title=player.work?'查看最高分作品集':'这条纪录暂未留图';
            open.setAttribute('aria-label',player.name+'，'+player.score+' 分，'+open.title);
            if(!player.work) open.append(create('small','noWork','未留图'));
            open.onclick=()=>viewPortfolio(player,url);
            row.append(rank,open,create('b','points',player.score+' 分'));
            list.append(row);
          }
        } catch(e) {
          list.replaceChildren(create('p','empty',e.message));
        } finally {refresh.disabled=false;}
      }
      refresh.onclick=()=>load();
      load(initial,notice);
    }
    function offer(game,update,offerGhost) {
      const form=$('entry'),handle=$('handle'),button=$('publish'),hint=$('entryHint');
      const live=online&&game.race&&game.rules===1;
      // A zero on disk may be a five-point run still waiting on a room claim.
      const touched=live&&game.trace().some(({x,y},i)=>{
        const b=SnakeGame.raceTarget(game.seed,i-1);
        return b&&x===b.x&&y===b.y;
      });
      const pendingReward=()=>touched&&!game.roomConfirmed;
      let mine=null,submitted=false,busy=false,renameOnly=false,signature,edited=false;
      const identity=online?runId(game).catch(()=>null):null;
      const draftKey=game.seed+'-'+game.moves.length+'-'+(live?game.score-5*game.bonusCount:game.score);
      const pending=read('failedEntry',null);
      handle.value=drafts.get(game)??(pending?.id===draftKey?pending.name:null)??read('nickname',game.playerName||'');
      const author=()=>handle.value.normalize('NFKC').trim();
      function refresh() {
        if(!form.isConnected)return;
        const eligible=online&&game.score>0;
        const prompt=pendingReward()?'房间奖励待确认，点上榜会先核对本局。':
          game.emperor?(eligible?'上榜公开昵称、最高分和原作。分享时使用当前版本。':'分享当前版本。署名与轨迹只在原作上显示。'):!online?'离线版可以署名保存。联网游戏可上榜。':
          !eligible?'本局照样可以署名，拿到 1 分就能上榜。':
          '点「上榜」公开昵称、最高分和作品图，参与双年展盲审。';
        const name=author();
        const belongs=mine && mine.name===name;
        const exact=belongs&&mine.work&&signature&&signature===mine.runId;
        update(name,belongs?{...mine,personal:!exact}:null);
        if(busy)return;
        button.hidden=!eligible&&!pendingReward();
        const canAdd=!pendingReward()&&belongs && mine.score===game.score && !mine.work;
        const done=!pendingReward()&&belongs && mine.score>=game.score && !canAdd;
        button.disabled=Boolean(done||busy);
        renameOnly=Boolean(eligible&&!pendingReward()&&name&&mine&&!belongs&&mine.score>=game.score&&
          (mine.work||mine.score>game.score));
        const tied=done&&mine.score===game.score&&!exact;
        button.textContent=renameOnly?'改名':canAdd?'补交作品':tied?'追平纪录':done?(exact?'已上榜':'已保留最高分'):'上榜';
        hint.textContent=renameOnly?'改名会更新全球榜署名，保留 '+mine.score+' 分和原作品。':
          canAdd?'已追平纪录，点「补交作品」公开这局的作品图。':
          tied?'追平纪录，榜上仍是上次作品。':
          done?'全球第 '+mine.rank+' 名'+(exact?' · 已写入作品集':' · 按最高分 '+mine.score+' 分排名'):prompt;
        if(tied){
          const view=create('button','plain','查看榜上作品');
          view.type='button';view.id='viewBest';view.onclick=()=>viewPortfolio(mine,url);hint.append(view);
        }
      }
      handle.oninput=()=>{
        edited=true;
        drafts.set(game,handle.value);
        refresh();
      };
      refresh();
      // Reconcile old records even when a previous best would disable submission.
      // Only the submit handler below may publish the corrected run.
      const restoring=game.reopened&&pendingReward()?confirmRoom(game).then(roomKey=>{
        refresh();return roomKey;
      }).catch(()=>null):null;
      if(online && key)Promise.all([request('me'),identity]).then(([data,id])=>{
        if(!form.isConnected || submitted)return;
        signature=id;
        mine=data.mine;
        if(mine&&!edited&&!drafts.has(game)&&pending?.id!==draftKey)handle.value=mine.name;
        refresh();
      }).catch(()=>{if(form.isConnected&&!submitted)hint.textContent='全球榜暂时连不上，仍可分享本局作品。';});
      form.onsubmit=async e=>{
        e.preventDefault();
        if(busy || button.disabled || button.hidden || !online) return;
        const name=author();
        if (!matches(name)) {
          hint.textContent=errors.name;handle.focus();return;
        }
        const previous=mine?.name,changingName=renameOnly,epoch=withdrawn;
        submitted=busy=true;
        handle.disabled=button.disabled=true;
        button.textContent='提交中…';
        hint.textContent=renameOnly?'正在更新昵称…':game.race?'正在确认房间成绩…':'正在核对本局走法…';
        const player=playerKey();
        try {
          const roomKey=game.race&&!renameOnly?(await restoring||await confirmRoom(game)):undefined;
          if(key!==player||epoch!==withdrawn)return;
          if(!game.score){busy=false;refresh();return;}
          if(live)refresh();
          const {cols,rows,seed,moves,score,rules,bonusCount,race}=game;
          const payload={name,rename:edited,publishDrawing:true,utcOffset:new Date().getTimezoneOffset(),roomKey,
            game:{cols,rows,seed,moves,score,rules,bonusCount,race}};
          let data;
          try{
            data=renameOnly?await request('rename',{name}):await request('submit',payload);
          }catch(e){
            // Repeating the same verified run under the same player is idempotent.
            if(renameOnly||!e.transient||navigator.onLine===false)throw e;
            hint.textContent='网络波动，正在重试一次…';
            await new Promise(resolve=>setTimeout(resolve,450));
            if(key!==player||epoch!==withdrawn)return;
            data=await request('submit',payload);
          }
          mine=data.mine;signature=await identity;
          if(!mine)throw new Error(errors.unavailable);
          if(key!==player)throw new Error('浏览器身份发生变化，请刷新后重试。');
          remember(mine.name,previous);
          if(read('failedEntry',null)?.id===draftKey)save('failedEntry',null);
          drafts.delete(game);
          if(!form.isConnected)return;
          handle.value=mine.name;
          if(data.saved&&mine.score===game.score)offerGhost?.(game,form);
          busy=false;refresh();
          if(changingName)hint.prepend('已改名 · ');
          else if(name!==mine.name)hint.textContent='未改名，请到全球榜点「改名」。';
        } catch(e) {
          save('failedEntry',{id:draftKey,name});
          hint.textContent=navigator.onLine===false?'网络已断开，恢复后点「重试上榜」。':e.message;
          button.disabled=false;
          button.textContent=renameOnly?'改名':'重试上榜';
        } finally {
          busy=false;
          if(form.isConnected){
            handle.disabled=false;
            if(button.textContent==='提交中…'){
              button.textContent='重试上榜';
              button.disabled=false;
              hint.textContent='浏览器身份发生变化，请确认昵称后重试。';
            }
          }
        }
      };
      return refresh;
    }
    return {showGlobal,offer,playerKey};
  }
  window.connectRankings=connect;
})();
