(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('field'), ctx = canvas.getContext('2d');
  const scenery = document.createElement('canvas');
  scenery.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  scenery.setAttribute('aria-hidden','true');
  canvas.before(scenery);
  const scene=scenery.getContext('2d',{alpha:false});
  let splashPainted,stepStart=0,deadline=Infinity,lean=null;
  const face = new Image();
  face.src = 'head.jpg';
  const portrait = matchMedia('(max-width:650px) and (orientation:portrait), (pointer:coarse) and (orientation:portrait)');
  const shortPortrait = matchMedia('(orientation:portrait) and (max-height:560px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const storageKey = name=>window.SkylineProfiles?.key(name)??'skyline.'+name;
  const read = (key, fallback) => {
    try {return JSON.parse(localStorage.getItem(storageKey(key))) ?? fallback;}
    catch {return fallback;}
  };
  function save(key, value) {
    try { localStorage.setItem(storageKey(key), JSON.stringify(value)); }
    catch { /* Keep scores in memory if this browser blocks persistent storage. */ }
  }
  let best = Number(read('best', 0)) || 0, history = read('history', []);
  if (!Array.isArray(history)) history = [];
  let skin=read('skin','classic');
  if(!Object.hasOwn(Outfits.names,skin)||skin==='laureate'&&!read('laureate',false)) skin='classic';
  let sound = read('sound', true), audio;
  const totals=read('totals',{points:0,bonuses:0,rounds:0});
  let finishedAt, protectUntil=0, walk=null;
  let game, activePanel = '', nextTick=Infinity, toastTimer, before, lastFrame = 0;
  let width, height, grid, particles = [], startBest, bite;
  const two = n => String(n).padStart(2, '0');
  const ranks = connectRankings({panel,showLocal:()=>show('records'),read,save,confirmRoom});
  // The submitted game can be any of the last five rounds. Match the
  // complete replay, then apply only the part not yet counted locally.
  function reconcile(g){
    if(g.score>best){best=g.score;save('best',best);}
    const entry=history.find(({replay:r})=>r?.race&&r.seed===g.seed&&r.moves===g.moves&&
      r.race.code===g.race.code&&r.race.side===g.race.side&&(r.race.round||1)===(g.race.round||1));
    if(entry){
      const delta=g.bonusCount-entry.replay.bonusCount;
      if(delta>0&&entry.score+5*delta===g.score){
        totals.points+=5*delta;totals.bonuses+=delta;
        entry.score=entry.replay.score=g.score;
        entry.replay.bonusCount=g.bonusCount;
        save('totals',totals);save('history',history);
      }
    }
    if(game===g)hud();
  }
  async function confirmRoom(g){
    const key=await duel.confirmRoom(g);
    if(g.rules===1)reconcile(g);
    return key;
  }

  let ending=false,lastFinish=null,refreshEntry;
  const duel=makeDuel({panel,begin:beginDuel,read,save,unlock,portrait,notify:won=>{
    if(won){
      if(game.score>best){best=game.score;save('best',best);}
      if(game===lastFinish){
        reconcile(game);
        if(activePanel==='end')refreshEntry?.();
      }
      if(!ending&&game.state==='playing'){
        bite={start:performance.now(),food:null,travel:120};
        burst(game.snake[0],true);beep(440,1900,.38);
      }
    }
    hud();
    message(won?'刷到医药费啦！ +5':'医药费被刷完了！',1550);
  }});
  Academy.init({panel,read,save,home});
  window.SkylineProfiles?.init({panel});
  window.addEventListener('academytitle',()=>window.onacademytitlechange?.());
  const studio=makeStudio({panel,read,save,playerKey:ranks.playerKey,begin:beginDuel,duel});
  const chase=window.makeBccChase?.(beep,studio.bccLine);
  window.Bags?.init({panel,read,save,practice:studio.practice});
  function bagCount(){
    const n=window.Bags?.count();
    if(n)$('wardrobe').dataset.bags=n;
    else delete $('wardrobe').dataset.bags;
  }
  bagCount();window.addEventListener('bagschange',bagCount);
  const expo=makeExpo({panel,playerKey:ranks.playerKey,onAward:()=>save('laureate',true)});
  window.Arena=makeArena({panel,read,save,duel,studio});
  $('daily').onclick=studio.daily;
  $('expoBtn').onclick=()=>expo.open();
  $('clientBtn').onclick=studio.client;
  $('academyBtn').onclick=()=>Academy.open();
  let rotationUntil=0, carriedTurn=false, pauseTapAfter=0;
  const music=new Audio();
  music.preload='none';
  music.loop=true;
  music.src='arcade.mp3';
  let tunes=read('music',sound),unlocked=false,musicGain;
  function musicState(){
    const button=$('music');
    button.title=tunes?'关闭音乐':'开启音乐';
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(tunes));
    if(!tunes||document.hidden||!unlocked){music.pause();return;}
    const volume=game?.state==='playing' ? .20 : .34;
    if(musicGain)musicGain.gain.setTargetAtTime(volume,audio.currentTime,.14);
    else music.volume=volume;
    if(music.paused)music.play().catch(()=>{});
  }
  function startMusic(){
    if(!tunes||unlocked&&!music.paused)return;
    unlocked=true;
    if(location.protocol!=='file:'&&!musicGain){
      try{
        audio ||= new (window.AudioContext||window.webkitAudioContext)();
        const gain=audio.createGain();gain.gain.value=.2;
        audio.createMediaElementSource(music).connect(gain).connect(audio.destination);
        musicGain=gain;
      }catch{}
    }
    audio?.resume();
    musicState();
  }
  $('music').onclick=()=>{
    tunes=!tunes;save('music',tunes);
    if(tunes)startMusic();else musicState();
  };
  for(const type of ['pointerdown','keydown','click']){
    document.addEventListener(type,e=>{
      if(!e.target.closest?.('#music,#sound'))startMusic();
    },true);
  }
  document.addEventListener('visibilitychange',musicState);
  function newBoard() {
    lastFinish=null;
    game = portrait.matches ? new SnakeGame(15, 17) : new SnakeGame(24, 14);
    fitBoard();
  }
  function fitBoard() {
    const style = document.documentElement.style;
    rotationUntil=0;carriedTurn=false;
    $('board').classList.toggle('drafting',game.revision!=null);
    $('draftStage').style.setProperty('--spin',90*(game.revision||0)+'deg');
    style.setProperty('--ratio', game.cols + '/' + game.rows);
    style.setProperty('--scale', game.cols / game.rows);
    if(game.revision!=null){style.setProperty('--ratio','1');style.setProperty('--scale','1');}
    before = null; bite = null; walk=null;
    resize();
  }
  function resize() {
    const box = game.revision!=null ? {width:canvas.clientWidth,height:canvas.clientHeight}:canvas.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(1450000/(box.width*box.height)));
    width = box.width; height = box.height;
    const w=Math.round(width*dpr), h=Math.round(height*dpr);
    if(canvas.width!==w||canvas.height!==h){
      scenery.width=canvas.width=w;
      scenery.height=canvas.height=h;
    }
    splashPainted=undefined;
    for(const c of [ctx,scene])c.setTransform(w/width,0,0,h/height,0,0);
    grid = width / game.cols;
    render(performance.now());
  }
  function setIcon(button, icon, label) {
    $(button).querySelector('use').setAttribute('href', '#' + icon);
    $(button).setAttribute('aria-label', label);
    $(button).title = label;
  }
  function soundIcon() {setIcon('sound',sound?'loud':'mute',sound?'关闭音效':'打开音效');}
  function unlock() {
    if (!sound) return;
    try {audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume();}
    catch {audio = null;}
  }
  // Short effects have a separate switch from the looping soundtrack.
  function beep(start, end, length) {
    if (!sound || !audio) return;
    const o = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
    o.type = 'square';
    o.frequency.setValueAtTime(start, t);
    o.frequency.exponentialRampToValueAtTime(end, t + length);
    gain.gain.setValueAtTime(0.044,t);
    gain.gain.exponentialRampToValueAtTime(0.0001,t+length);
    o.connect(gain).connect(audio.destination);
    o.start(t); o.stop(t+length);
  }
  $('sound').onclick = () => {
    sound = !sound; save('sound', sound); soundIcon();
    unlock(); beep(430,760,.11);
  };
  function hud() {
    musicState();
    $('score').textContent = two(game.score);
    $('best').textContent = two(best);
    $('goal').textContent = game.graduated ? '已毕业' : '毕业进度';
    $('progress').textContent = game.graduated ? '× '+Math.floor(game.score/10) : game.score + ' / 10';
    [...$('track').children].forEach((seg,i)=>seg.classList.toggle('full',i<game.score));
    $('pause').hidden = !['playing','paused'].includes(game.state);
    $('home').hidden = game.state !== 'ready';
    updateClock();
  }
  function updateClock(){
    chase?.sync(game,before);
    const topic=game.daily||game.practice,now=$('themeNow');
    now.hidden=(!topic&&game.revision==null)||game.state!=='playing';
    if(!now.hidden&&game.revision!=null){
      const hint='下一步 '+SnakeControls.preview(game);
      if(now.textContent!==hint)now.textContent=hint;
    }else if(!now.hidden){
      const points=' +'+game.designBonus(topic.metric);
      if(now.textContent!==topic.title+points){
        const title=document.createElement('span');
        title.textContent=topic.title;
        now.replaceChildren(title,points);
      }
    }
    const bonus=duel.bonus(game), clock=$('bonusClock');
    clock.hidden=!bonus||game.state!=='playing';
    if(!clock.hidden){
      const seconds=Math.ceil(bonus.remaining/1000);
      const label=(game.revision!=null&&shortPortrait.matches?'+5 ':'老奶奶 +5 · ')+seconds+'秒';
      if(clock.textContent!==label)clock.textContent=label;
      clock.classList.toggle('urgent',seconds<=3);
    }
  }
  function message(text, ms) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    toastTimer = setTimeout(()=>$('toast').textContent='',ms);
  }
  function panel(type,title,button,html,extra='') {
    if(activePanel==='club'&&type!=='club')Arena.stop();
    activePanel = type;
    $('rematch').hidden=true;
    $('panel').dataset.view=type;
    $('cabinet').inert=$('pad').inert=true;
    document.querySelector('.repo').inert=true;
    $('panelTitle').textContent = title;
    $('panelBody').innerHTML = html;
    $('action').textContent = button;
    $('second').textContent = extra;
    $('second').hidden = !extra;
    $('curtain').hidden = false;
    $('panel').scrollTop = 0;
    $('action').focus({preventScroll:true});
    if(type==='pause')duel.pauseOptions?.();
  }
  function hide() {
    activePanel = '';
    $('cabinet').inert=$('pad').inert=false;
    document.querySelector('.repo').inert=false;
    $('curtain').hidden = true;
    $('panelBody').replaceChildren();
    document.activeElement?.blur();
  }
  function home() {
    duel.clear();hide(); message('',0); particles = [];
    nextTick=Infinity; newBoard(); hud();
    window.SkylineProfiles?.refresh();
  }
  function pause() {
    if (game.state !== 'playing') return;
    game.pause(); musicState();nextTick=Infinity; before = null; bite = null;
    panel('pause','游戏暂停','继续游戏','<p class="big">当前得分　<strong>'+two(game.score)+'</strong></p>','回到首页');
  }
  function resume() {
    hide(); game.resume(); hud();
    launch(Math.max(duel.live?180:140,rotationUntil-performance.now()));
  }
  function closePanel() {
    if(ending)return;
    if(activePanel==='bags')return $('wardrobe').onclick();
    if(activePanel==='practice')return location.protocol==='file:'?home():studio.daily();
    if(activePanel==='spectate'||activePanel==='arena')return duel.open();
    if(activePanel==='club'||activePanel==='ghosts')return Arena.open();
    if(activePanel==='daily'||activePanel==='client'||activePanel==='expo'||activePanel==='academy')return home();
    if(activePanel==='room'||activePanel==='lobby'||activePanel==='rematch')return home();
    if (activePanel==='pause') resume();
    else if (game.state==='paused') {
      panel('pause','游戏暂停','继续游戏','<p class="big">当前得分　<strong>'+two(game.score)+'</strong></p>','回到首页');
    } else if (game.state==='over'||game.state==='won') {
      if(activePanel==='end') home(); else result();
    } else hide();
  }
  function show(type) {
    if(ending)return;
    if(game.state==='playing') pause();
    if(type==='global') return ranks.showGlobal();
    if (type==='help') {
      panel(type, '玩法说明', '知道了', '<p>用方向键、WASD、手机十字键或滑动转向。撞墙或咬到自己就结束，不能原地掉头。</p><p>吃到一个金色标志得 1 分，卡通身体长一格。差 1 分毕业时，标志变成毕业证。满 10 分自动戴上学位帽。</p><p>第 8 步出现限时老奶奶，10 秒内追上她加 5 分。退场 17 秒后再来，暂停不计时。</p><p>每日赛和自由选题中，长到 8 节可能被 BCC 抽查。黄标倒数 5 步，变红后追你 30 步。被抓一次掉 3 节尾巴，分数保留。</p><p>空格键或轻点棋盘暂停。实时联机中，对手不跟着暂停。两人同时追同一位老奶奶，服务器先确认的玩家拿走 5 分。</p><p>网页版得 1 分就能留名上榜。上榜后作品图会带上排名。点“一键分享”发图，点“最高”可重开最近 5 局的结算页，补录成绩。</p><p><a href="guide.html" target="_blank" rel="noopener">蛇蛇建筑学院 · 查看玩法与扫码邀请卡 ↗</a></p>');
    } else {
      const list=history.map((entry,i)=>{
        const date=new Date(entry.time), stamp=[date.getMonth()+1,date.getDate()].map(two).join('/')+' '+[date.getHours(),date.getMinutes()].map(two).join(':');
        const reopen=entry.replay && game.state!=='paused'?'<button data-reopen="'+i+'">结算</button>':'';
        return '<div class="record">'+stamp+'<span>'+((Number(entry.score)>=10)?'<em>已毕业</em> ':'')+two(Number(entry.score))+' 分</span>'+reopen+'</div>';
      }).join('');
      panel(type,'本机记录','返回','<div class="bar"><span>本机最高分　'+two(best)+'</span><button id="toGlobal">全球榜</button></div>'+'<div class="totals">累计 '+totals.points+' 分 · 偷刷医药费 '+totals.bonuses+' 次</div>'+(list?'<p>最近 5 局</p>'+list:'<p>还没有完成的对局。去拿第一份毕业证吧！</p>'));
      $('toGlobal').onclick=()=>show('global');
      for(const button of document.querySelectorAll('[data-reopen]')){
        button.onclick=()=>{
          const entry=history[Number(button.dataset.reopen)];
          const finished=duel.restore(entry.replay);
          if(!finished){button.textContent='无法恢复';button.disabled=true;return;}
          finished.reopened=true;
          finished.historyReplay=entry.replay;
          if(Number.isInteger(entry.replay.revision))finished.revision=entry.replay.revision;
          if(Number.isInteger(entry.replay.aiScore))finished.aiScore=entry.replay.aiScore;
          if(entry.replay.daily)finished.daily=SnakeGame.brief(entry.replay.daily);
          if(entry.replay.practice)finished.practice=studio.themes.find(t=>t.metric===entry.replay.practice);
          if(entry.replay.bounty)finished.bounty=entry.replay.bounty;
          finished.emperor=entry.replay.emperor===true;
          duel.clear();game=finished;fitBoard();
          finishedAt=entry.time;
          startBest=best;
          before=bite=null;particles=[];
          hud();result();
        };
      }
    }
  }
  function emperorEquipped(){
    return window.Trinkets?.chosen().back==='emperor';
  }
  function result() {
    game.emperor??=emperorEquipped();
    panel('end',game.state==='won'?'完美通关！':game.score>startBest?'刷新最高分！':'本局作品集',duel.online?'大厅':game.daily?'每日赛':game.practice?'自由选题':game.bounty?'悬赏大厅':'再来一局',
      `<div class="printFrame"><img id="sheet" alt="本局作品集" width="1080" height="1350">
         <div class="printEdition" hidden>
           <span><b id="editionName">皇帝的作品集</b><small id="editionInfo">仅同等学历可见</small></span>
           <button type="button" id="toggleEdition" aria-controls="sheet">看原作</button>
         </div>
       </div>
       <section id="resultTools">
         <div class="summary"><strong>${two(game.score)}</strong> 分 <span>${game.graduated?'拿到 '+Math.floor(game.score/10)+' 份毕业证！':'还差 '+(10-game.score)+' 分毕业'}</span></div>
         <div id="breakdown">道具 ${game.score-5*game.bonusCount} 分 <span>偷刷医药费 ${game.bonusCount} 次 · +${5*game.bonusCount} 分</span></div>
         <div id="matchResult" role="status"></div>
         <div id="invite" hidden></div>
         <form id="entry">
           <div class="fields">
             <input id="handle" aria-label="作品署名和上榜昵称" placeholder="作品署名，最多 12 字" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false">
             <button id="publish" type="submit">上榜</button>
           </div>
           <p id="entryHint" class="hint" role="status"></p>
         </form>
         <div class="export">
           <button id="sharePrint"><svg viewBox="0 0 24 24"><path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/></svg>一键分享</button>
           <button id="savePrint"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>保存图片</button>
         </div>
         <div id="shareInfo" role="status"></div>
       </section>`,'全球榜');
    duel.summary();
    if((game.bounty||game.aiScore!=null)&&!duel.active){
      const {score,name}=game.bounty||{score:game.aiScore,name:'AI 建筑师'};
      const verdict=game.score>score?'你赢了！':game.score===score?'平局':'惜败！';
      $('matchResult').textContent=verdict+'　你 '+game.score+' ∶ '+score+' '+name;
    }
    // A browser can reject a large canvas allocation. Ranking doesn't need a PNG.
    let paint,shownScore=game.score;
    function preview(...args){
      try{
        if(shownScore!==game.score){
          shownScore=game.score;
          $('resultTools').querySelector('.summary strong').textContent=two(game.score);
          $('resultTools').querySelector('.summary span').textContent=game.graduated?'拿到 '+Math.floor(game.score/10)+' 份毕业证！':'还差 '+(10-game.score)+' 分毕业';
          $('breakdown').querySelector('span').textContent='偷刷医药费 '+game.bonusCount+' 次 · +'+5*game.bonusCount+' 分';
        }
        paint??=attachPortfolio(game,new Date(finishedAt));
        paint(...args);
      }catch{
        $('shareInfo').textContent='图片生成失败，仍可提交分数。';
        $('sheet').closest('.printFrame').hidden=true;
        $('sharePrint').disabled=$('savePrint').disabled=true;
      }
    }
    const current=game;
    current.seal=read('laureate',false);
    current.credit=Academy.title()||window.Trinkets?.secret()?.[0]||'';
    if(current.practice)studio.practiceResult(current,preview);
    else if(current.daily)studio.dailyResult(current,preview,receipt=>{
      if(current.historyReplay&&history.some(entry=>entry.replay===current.historyReplay)){
        current.historyReplay.receipt=receipt;
        save('history',history);
      }
    });
    else refreshEntry=ranks.offer(current,preview,studio.offerGhost);
    Academy.result(current,$('resultTools'));
    if(game.newBags){
      const gift=document.createElement('button');gift.className='plain';gift.id='earnedBag';
      gift.textContent='档案袋 +'+game.newBags+' · 换装里拆';
      gift.onclick=()=>{if(performance.now()>=protectUntil){home();Bags.open();}};
      $('shareInfo').after(gift);
    }
  }
  function beginDuel(g){
    nextTick=Infinity;hide();message('',0);particles=[];
    lastFinish=null;game=g;startBest=best;
    fitBoard();hud();
    if(game.state==='over'||game.state==='won'){
      finishedAt=Date.now();
      protectUntil=performance.now()+750;result();return;
    }
    beep(240,670,.17);
    launch(duel.live?180:115);
  }
  function start() {
    if(ending)return;
    if(game.practice){const topic=game.practice;home();studio.practice(topic.metric);return;}
    if(game.daily){home();studio.daily();return;}
    if(game.revision!=null){home();studio.play();return;}
    if(game.aiScore!=null){home();duel.ai();return;}
    if(game.bounty){home();studio.ghosts();return;}
    if(duel.online){home();duel.open();return;}
    if(duel.active)return duel.ai();
    unlock(); hide(); message('',0);
    if (game.state!=='ready') newBoard();
    game.start(); startBest=best; before=null; particles=[];
    beep(240,670,.17); hud(); launch(115);
  }
  $('action').onclick=()=>{
    if(activePanel==='end')start();else closePanel();
  };
  $('second').onclick=()=>activePanel==='end'?show('global'):home();
  $('dismiss').onclick=closePanel;
  $('start').onclick=start;
  $('battle').onclick=()=>duel.open();
  $('wardrobe').onclick=()=>{
    panel('wardrobe','换装间','返回','<div id="wardrobeGrid"></div>');
    Outfits.menu(skin,face,id=>{
      skin=id;
      save('skin',id);
      hide();
      $('wardrobe').focus({preventScroll:true});
    },reduced.matches,read('laureate',false));
  };
  $('records').onclick=()=>show('records');
  $('ranking').onclick=()=>show('global');
  $('help').onclick=()=>show('help');
  $('pause').onclick=()=>{if(!activePanel)pause();};
  const curtain=$('curtain');
  curtain.onclick=e=>{
    if(e.target===curtain&&!['end','room','club','rematch'].includes(activePanel))closePanel();
  };
  // The right arrow can land directly on Publish. Remember touches that
  // started during the grace period even if the finger lifts later.
  let blockedTap=false;
  function guardResult(e){
    if(activePanel!=='end')return;
    if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||
       (!e.pointerType&&e.detail&&matchMedia('(pointer:coarse)').matches)){
      const early=performance.now()<protectUntil;
      if(e.type==='pointerdown')blockedTap=early;
      if(early||blockedTap){
        e.preventDefault();e.stopImmediatePropagation();
      }
      if(e.type==='click')blockedTap=false;
    }
  }
  curtain.addEventListener('pointerdown',guardResult,true);
  curtain.addEventListener('click',guardResult,true);
  $('fullscreen').onclick=async()=>{
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
      else {
        const large=document.body.classList.toggle('large');
        setIcon('fullscreen',large?'shrink':'expand',large?'还原':'放大');
      }
    } catch { message('浏览器不支持全屏',1500); }
  };
  document.addEventListener('fullscreenchange',()=>{
    setIcon('fullscreen',document.fullscreenElement?'shrink':'expand',document.fullscreenElement?'退出全屏':'全屏');
  });

  function steer(dir) {
    if(activePanel||ending) return;
    if(game.state==='ready') start();
    dir=SnakeControls.turn(game,dir,carriedTurn);
    if(!dir)return;
    carriedTurn=false;
    if(game.revision!=null)updateClock();
    if(rotationUntil||game.queue.length!==1)return;
    const now=performance.now();
    lean={dir,at:now,move:game.moves.length+1};
    // Finish the current segment promptly without jumping over the corner.
    // Borrow from this step only. The normal clock limits repeated taps, so
    // steering cannot add extra steps to a live race.
    const remaining=nextTick-now;
    if(remaining<=0)return;
    const budget=duel.live?145:Math.min(150,Math.max(96,190-4*game.score)*.8);
    const due=Math.max(deadline-budget,now+(before?Math.min(58,remaining*.31):0));
    if(due>=nextTick)return;
    const fraction=(due-now)/remaining;
    if(before)stepStart=now-(now-stepStart)*fraction;
    if(bite?.food)bite.travel=Math.min(bite.travel,Math.max(1,due-bite.start));
    nextTick=due;
  }
  const keys={ArrowUp:'up',ArrowRight:'right',ArrowDown:'down',ArrowLeft:'left',KeyW:'up',KeyD:'right',KeyS:'down',KeyA:'left'};
  document.addEventListener('keydown',e=>{
    if (document.querySelector('dialog[open]')||activePanel==='club'&&e.code!=='Escape')return;
    if (e.metaKey||e.ctrlKey||e.altKey||e.isComposing) return;
    if(e.target.tagName==='INPUT'){
      if(e.code==='Escape')e.target.blur();
      return;
    }
    if(activePanel && e.target.tagName==='BUTTON' && e.target!==$('action') && e.code==='Space') return;
    if(e.code in keys) {
      e.preventDefault();
      if(!e.repeat) steer(keys[e.code]);
    } else if(e.code==='Space'||e.code==='KeyP') {
      if (e.code==='Space' && e.target.tagName==='BUTTON' && !['pause','end'].includes(activePanel) && game.state!=='playing') return;
      e.preventDefault();
      if (e.repeat) return;
      if(activePanel==='pause')resume();
      else if(game.state==='playing')pause();
      else if(!activePanel||activePanel==='end')start();
    } else if(e.code==='Escape'){
      if(activePanel) closePanel(); else pause();
    } else if(e.code==='Enter'&&!activePanel&&game.state==='ready'&&e.target===document.body) start();
  });
  const pad=$('pad');
  const contacts=new Map();
  function press(e) {
    const key=(e.type==='pointerdown'?e.target:document.elementFromPoint(e.clientX,e.clientY))?.closest('[data-dir]');
    const old=contacts.get(e.pointerId);
    if(old===key)return;
    old?.classList.remove('pressed');
    contacts.set(e.pointerId,key);
    if(key) {
      key.classList.add('pressed');
      steer(key.dataset.dir);
    }
  }
  pad.onpointerdown=e=>{
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,null);
    press(e);
  };
  pad.onpointermove=e=>{if(contacts.has(e.pointerId))press(e);};
  pad.onlostpointercapture=pad.onpointercancel=pad.onpointerup=e=>{
    contacts.get(e.pointerId)?.classList.remove('pressed');
    contacts.delete(e.pointerId);
  };
  pad.onclick=e=>{if(e.detail===0 && e.target.dataset.dir)steer(e.target.dataset.dir);};
  let finger;
  canvas.onpointerdown=e=>{
    if(!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    finger={x:e.clientX,y:e.clientY,canPause:performance.now()>=pauseTapAfter};
  };
  canvas.onpointermove=e=>{
    if(!finger||!e.isPrimary) return;
    const dir=SnakeControls.swipe(finger,e.clientX,e.clientY,game,carriedTurn);
    if(dir)steer(dir);
  };
  canvas.onpointerup=e=>{
    if(!e.isPrimary)return;
    if(finger?.canPause&&game.state==='playing')pause();
    finger=null;
  };
  canvas.onpointercancel=()=>finger=null;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('blur',pause);

  function launch(delay){
    pauseTapAfter=performance.now()+320;
    schedule(delay);
  }
  function schedule(delay) {
    lean=null;deadline=nextTick=performance.now()+delay;
  }
  function tick() {
    if(game.state!=='playing')return;
    rotationUntil=0;carriedTurn=false;
    before=game.snake.slice();
    const pickup=game.food, target=duel.bonus(game),oldBonus=target&&{...target};
    const previousScore=game.score;
    const event=game.step();
    duel.tick(oldBonus);
    const bonus=duel.bonus(game);
    const interval=duel.live?180:Math.max(96,190-4*game.score);
    // Repay an early turn over several cells instead of a long pause.
    deadline=Math.max(deadline,stepStart)+interval;
    nextTick=Math.min(deadline,stepStart+interval*1.20);
    const promoted=Math.floor(game.score/10)>Math.floor(previousScore/10);
    if(oldBonus && bonus && (oldBonus.x!==bonus.x || oldBonus.y!==bonus.y)){
      walk={from:oldBonus,start:performance.now()};
    }else if(!bonus || !oldBonus)walk=null;
    updateClock();
    if(game.score>previousScore) {
      bite={start:performance.now(),food:event==='bonus'?null:pickup,travel:interval};
    }
    if(game.score>best){best=game.score;save('best',best);}
    if(event==='won'||event==='over'){
      before=null; message('',0);
      finishRound(event);return;
    }
    if(game.revision!=null&&game.moves.length%28===12){
      // Preserve the next turn in board space. While the paper turns, the
      // first new input can replace it without shortening the pause.
      game.revision++;carriedTurn=game.queue.length>0;
      updateClock();
      $('draftStage').style.setProperty('--spin',(90*game.revision)+'deg');
      message(['甲方说，这版再转 90°','国际化的方向找到了','还是第一版好'][game.revision%3],1350);
      before=null;schedule(1100);rotationUntil=nextTick;
    }
    if(event!=='move') {
      hud(); burst(game.snake[0],promoted||event==='bonus');
      if(event==='bonus'){
        beep(440,1900,.38);
        message('刷到医药费啦！ +5',1450);
      }else if(event==='graduate'){
        beep(350,1700,.4);
        message(game.score===10?'毕业啦！学位帽已解锁':'又拿到一份毕业证！',1300);
      }
      if(event==='eat'){
        beep(660,1060,.12);
        if(game.score%10===9)message('下一件是毕业证！',900);
      }
    }
  }
  async function finishRound(event){
    ending=true;finishedAt=Date.now();
    beep(310,55,.4);hud();
    const recorded=duel.finish();
    const animation=event==='won'?Promise.resolve():new Promise(done=>playFinale(canvas,game,reduced.matches,done));
    const {cols,rows,seed,moves,score,rules,bonusCount,race}=game;
    totals.points+=score;totals.bonuses+=bonusCount;totals.rounds++;
    save('totals',totals);
    const replay={cols,rows,seed,moves,score,rules,bonusCount,race,daily:game.daily?.day,practice:game.practice?.metric,bounty:game.bounty};
    if(game.segmented)replay.segmented=true;
    if(game.revision!=null)replay.revision=game.revision;
    if(duel.aiScore!=null)replay.aiScore=duel.aiScore;
    game.historyReplay=replay;
    game.emperor=emperorEquipped();
    if(game.emperor)replay.emperor=true;
    history=[{score,time:finishedAt,replay},...history].slice(0,5);
    save('history',history);
    lastFinish=game;
    await animation;
    if(recorded)await Promise.race([recorded,new Promise(done=>setTimeout(done,550))]);
    Academy.record(game);
    game.newBags=window.Bags?.record(game);bagCount();
    ending=false;
    protectUntil=performance.now()+750;
    hud();result();
  }
  function burst(pos,large) {
    if(reduced.matches)return;
    const start=performance.now();
    for(let i=0;i<(large?70:9);i++){
      const angle=Math.random()*2*Math.PI;
      particles.push({x:(pos.x+.5)*grid,y:(pos.y+.5)*grid,
        vx:Math.cos(angle)*grid*(large?6:1.4),vy:(Math.sin(angle)-(large ? .5 : 0))*grid*(large?5:1.5),
        start,duration:large?1000:380,col:['#ffe56a','#abfc68','#65ceff','#ff7cb0'][i%4]});
    }
  }
  function paintScenery(splash) {
    const grad=scene.createLinearGradient(0,0,0,height);
    grad.addColorStop(0,'#141940');grad.addColorStop(1,splash?'#2d2767':'#161d46');
    scene.fillStyle=grad;scene.fillRect(0,0,width,height);
    scene.fillStyle=splash?'#8990fd17':'#949aff21';
    for(let i=1;i<game.cols;i++)scene.fillRect(i*grid,0,1,height);
    for(let i=1;i<game.rows;i++)scene.fillRect(0,i*grid,width,1);
    if(!splash){
      const theme=game.daily||game.practice;
      if(theme){
        scene.fillStyle=theme.color+'44';scene.fillRect(0,0,width,height);
        if(theme.metric==='edge'){
          scene.strokeStyle='#64f9ec35';scene.lineWidth=grid;
          scene.strokeRect(grid/2,grid/2,width-grid,height-grid);scene.lineWidth=1;
        }
      }
      return;
    }
    const unit=width/240;
    for(let i=0;i<40;i++){
      const h=(2+Math.abs(Math.sin(i*23.6))*9+Math.abs(i-19)*.55)*unit;
      const x=i*6*unit;
      scene.fillStyle='#171943';scene.fillRect(x,height-h,6.2*unit,h);
      if(i%3===0)scene.fillRect(x+unit*1.5,height-h-3*unit,unit*3,4*unit);
      if(i%6===0)scene.fillRect(x+unit*2.9,height-h-8*unit,unit*.5,7*unit);
      scene.fillStyle='#6165b577';
      for(let y=height-h+2*unit;y<height;y+=3*unit) {
        if(Math.sin(y*i)>0)scene.fillRect(x+unit,y,unit,unit);
        if(Math.cos(y*i)>0)scene.fillRect(x+unit*3.6,y,unit,unit);
      }
    }
  }
  function background(splash,t){
    if(splashPainted!==splash){
      paintScenery(splash);
      splashPainted=splash;
    }
    ctx.clearRect(0,0,width,height);
    if(!splash)return;
    for(const [x,y,r] of [[.08,.19,1.2],[.89,.35,1.4],[.12,.67,.9],[.84,.73,1.1],[.23,.79,.8],[.39,.39,.68],[.7,.39,.6],[.51,.89,.65],[.935,.59,.65],[.21,.08,.6]]){
      const a=(1+.23*Math.sin(t*.003+x*11))*r*Math.min(2.7,width/200);
      ctx.fillStyle=y>.6||x<.1?'#ffdd76':'#b3adff';
      ctx.fillRect(width*x-a/2,height*y-a*2.1,a,a*4.2);
      ctx.fillRect(width*x-a*1.8,height*y-a/2,a*3.6,a);
    }
  }
  function render(now) {
    if(ending)return;
    const ready=game.state==='ready';
    const t=reduced.matches?0:now;
    background(ready,t);
    if(ready){drawIdle(ctx,game,grid,t,skin,face);return;}
    duel.draw(now,reduced.matches);
    const blend=before&&!reduced.matches?Math.min(1,Math.max(0,(now-stepStart)/(nextTick-stepStart))):1;
    // Place pursuit effects below all pickups and the player, even mid-step.
    if(game.rules===3)chase?.draw(ctx,game,grid,blend,t);
    const f=game.food;
    if(f)Art.food(ctx,(f.x+.5)*grid,(f.y+.5+.04*Math.sin(t/230))*grid,grid*.98,f.kind);
    const b=duel.bonus(game);
    if(b){
      const ease=walk&&!reduced.matches?Math.max(0,1-(now-walk.start)/210):0;
      const x=b.x+(ease?(walk.from.x-b.x)*ease:0);
      const y=b.y+(ease?(walk.from.y-b.y)*ease:0);
      Art.bonus(ctx,x,y,grid,game.cols,game.rows,b,t);
    }
    const points=game.snake.map((a,i)=>{
      const b=before?.[i]||before?.[i-1]||a;
      return {x:(b.x+(a.x-b.x)*blend+.5)*grid,y:(b.y+(a.y-b.y)*blend+.5)*grid};
    });
    // The head leans into a legal turn immediately. Body, pickup and
    // collision coordinates still follow only the discrete grid path.
    if(lean&&!reduced.matches&&game.state==='playing'){
      const delta=lean.move-game.moves.length;
      if(delta<0)lean=null;
      else {
        const amount=grid*.105*Math.min(1,Math.max(0,(now-lean.at+8)/21))*(delta?1:(1-blend)**2);
        const head=points[0];
        if(lean.dir==='up')head.y-=amount;
        if(lean.dir==='down')head.y+=amount;
        if(lean.dir==='left')head.x-=amount;
        if(lean.dir==='right')head.x+=amount;
      }
    }
    Art.person(ctx,points,grid,game.state==='playing'?t:0,skin);
    const {x,y}=points[0];
    const edge=Math.min(y, height-y);
    // Sync the bite to contact. The snake glides one cell after each game tick.
    const age=bite?Math.max(0,now-bite.start):Infinity;
    const travel=bite?.travel||1;
    const closing=Math.max(0,(age-travel)/150);
    const open=Math.min(1,age/65)*Math.max(0,1-closing*closing);
    const s=Math.min(grid*1.23, edge*0.58+grid*.59)*(1+(reduced.matches?0:.18*open));
    const cx=Math.max(s*.5,Math.min(width-s*.5,x));
    const cy=Math.max(s*(game.graduated ? .95 : skin==='chick' ? .88 : .67),Math.min(height-s*.68,y));
    Outfits.head(ctx,cx,cy,s,face,game.graduated,open,skin);
    window.Trinkets?.draw(ctx,points,grid,t,open);
    if (bite?.food && !reduced.matches && age<travel) {
      const p=age/travel, target=bite.food;
      const fx=(target.x+.5)*grid, fy=(target.y+.5)*grid;
      const mouthX=cx+s*.02, mouthY=cy+s*.45;
      Art.food(ctx,fx+(mouthX-fx)*p,fy+(mouthY-fy)*(1-(1-p)**3),grid*.94*(1-p),target.kind);
    }
    if (closing>=1) bite=null;
    particles=particles.filter(p=>now-p.start<p.duration);
    for(const p of particles){
      const a=(now-p.start)/p.duration;
      if (a < .14) continue;
      ctx.fillStyle=p.col;
      ctx.fillRect(p.x+a*p.vx,p.y+a*p.vy+grid*2*a*a,grid*.14*(1-a),grid*.14*(1-a));
    }
  }
  // Movement and interpolation use the same clock. A late frame doesn't
  // permanently slow down every following step, or skip turns after a stall.
  function loop(t) {
    requestAnimationFrame(loop);
    if(ending||activePanel||document.hidden)return;
    if(game.state==='playing'){
      if(t>=nextTick){
        stepStart=Math.max(nextTick,t-40);
        tick();
      }
      if(!ending)render(t);
    }else if(game.state==='ready'&&t-lastFrame>=1000/60-1){
      render(t);
      lastFrame=t;
    }
  }
  for(let i=0;i<10;i++)$('track').append(document.createElement('i'));
  newBoard();hud();soundIcon();
  new ResizeObserver(resize).observe(canvas);
  portrait.addEventListener('change',()=>{if(game.state==='ready')newBoard();else pause();});
  requestAnimationFrame(loop);
  function invitation(){
    const code=location.hash.match(/^#room=([A-HJ-NP-Z2-9]{8})$/i)?.[1];
    if(game.state!=='ready')return;
    if(code||location.hash==='#battle')duel.open(code?.toUpperCase());
    else if(/^#practice(=|$)/.test(location.hash))studio.practice(location.hash.split('=')[1]);
    else if(location.hash==='#daily')studio.daily();
    else if(location.hash==='#trinkets'){
      $('wardrobe').onclick();$('trinketsTab').onclick();
    }
    else if(location.hash==='#bags')Bags.open();
    else if(location.hash==='#academy')Academy.open();
    else if(location.hash==='#expo')expo.open();
    else if(location.hash==='#blind')expo.open('blind');
    else if(location.hash==='#arena')Arena.open();
    else if(/^#club=[A-HJ-NP-Z2-9]{8}$/.test(location.hash))Arena.open(location.hash.slice(6));
  }
  window.addEventListener('hashchange',invitation);
  invitation();
  if(localStorageSafe())expo.status();
  function localStorageSafe(){try{return !!localStorage.getItem(storageKey('player'));}catch{return false;}}
})();
