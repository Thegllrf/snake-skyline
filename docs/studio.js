(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const endpoint='https://snake-skyline-scores.handymedal256.chatgpt.site/api/studio';
  const errors={closed:'已过北京时间零点，请回每日赛查看新题。',name:'昵称用 1–12 个字，以文字或数字开头。',
    best:'请先用这一局刷新全球榜纪录。',removed:'回放已撤下，换位对手吧。',replay:'走法未通过核验。',
    rules:'每日赛规则已更新，请刷新网页后重开。旧作品仍可保存。',
    full:'房间满了。',missing:'房间已过期或房号有误。',busy:'房间忙，正在同步。',late:'本局准备已结束。',invalid:'请检查特别对战房号。'};
  const el=(tag,text,cls='')=>{const node=document.createElement(tag);node.textContent=text;node.className=cls;return node;};
  const verdicts={
    reuse:'你跟学妹，校警跟你', edge:'对象漏气了', turns:'工牌比你先下班',
    height:'学历被打假了', line:'清华只认取餐码', bonus:'医保卡被冻结了', gifts:'老婆问你哪位'
  };
  const bccLine=g=>verdicts[(g.daily||g.practice)?.metric]||'学历被打假了';
  function notice(){
    const box=el('div','','bccNotice'),face=el('img',''),copy=el('div','');
    face.src='bcc.png';face.alt='';
    copy.append(el('b','BCC 随机抽查'),el('span','长到 8 节就可能被盯上。黄标预警，红标追你 30 步。被抓断尾 3 节，分数照留。'));
    box.append(face,copy);
    return box;
  }
  function showHits(g){
    if(!g.bccHits)return;
    $('matchResult').append(el('span','BCC 抓到 '+g.bccHits+' 次 · 尾巴 −'+g.bccLost+' 节 · '+bccLine(g),'bccVerdict'));
  }
  window.makeStudio=({panel,save,read,playerKey,begin,duel})=>{
    async function post(action,fields={}){
      if(location.protocol==='file:')throw new Error('请到网页版参加联机活动。');
      const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),7000);
      try{
        const response=await fetch(endpoint,{method:'POST',signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer',
          keepalive:action==='club'&&fields.op==='vote'&&!fields.ready,
          body:JSON.stringify({action,key:playerKey(),...fields}),cache:'no-store'});
        const data=await response.json();
        if(!response.ok)throw new Error(errors[data.error]||'连接不稳，请重试。');
        return data;
      }catch(e){throw new Error(e instanceof TypeError||e.name==='AbortError'?'连接不稳，请重试。':e.message);}
      finally{clearTimeout(timer);}
    }
    const themes=Array.from({length:7},(_,i)=>SnakeGame.brief('2024-01-0'+(i+1),true));
    const practiceKey=(metric,segmented)=>'practice.'+(segmented?'segmented.':'')+metric;
    function practice(metric,opener){
      panel('practice','自由选题','返回每日赛',`
        <p class="dayNote">七题随时开练，成绩只记在这台设备。正式排名和每日称号请参加当天竞赛。</p>
        <div id="topicList"></div>`);
      $('topicList').before(notice());
      const selected=themes.find(t=>t.metric===metric);
      for(const t of selected?[selected,...themes.filter(v=>v!==selected)]:themes){
        const b=el('button','');b.dataset.metric=t.metric;
        const best=read(practiceKey(t.metric,t.segmented),null);
        b.style.setProperty('--topic',t.color);
        const line=el('div','');
        line.append(el('b',t.title),el('small',t.rule));
        const legacy=t.segmented?read(practiceKey(t.metric,false),null):null;
        if(legacy!==null)line.append(el('small','旧制最佳 '+legacy+' 分'));
        b.append(line,el('span',best===null?'挑战 →':'最佳 '+best+' 分'));
        b.onclick=e=>{
          // Ignore a second tap where the button that opened this list just was.
          if(opener?.detail&&e.detail&&e.timeStamp-opener.timeStamp<320&&
            Math.hypot(e.clientX-opener.clientX,e.clientY-opener.clientY)<32)return;
          play(t,true);
        };
        $('topicList').append(b);
      }
    }
    function play(brief,training=false){
      duel.clear();
      // Follow the server's advertised rules across a rolling update. Local topics
      // always have the chase, while the rotating board keeps its regular rules.
      const g=new SnakeGame(15,17,brief?.seed,(training||brief?.rules===3)?3:2,brief?.segmented);
      if(training)g.practice=brief;
      else if(brief)g.daily=brief;
      else g.revision=0;
      g.start();begin(g);
    }
    function daily(){
      panel('daily','每日设计竞赛','返回首页',`
        <section id="brief"><span id="briefDate">今日命题</span><h3 id="briefName"></h3>
        <div id="briefStory"></div><b id="briefRule"></b></section>
        <div id="dailyModes"><button class="primary" id="enterDaily" disabled>参加今日竞赛</button><button id="freeChoice">自由选题</button></div>
        <div class="dayNote">全球同图 · 可重试 · 仅保留最高竞赛分<br>北京时间 00:00 换题，同分按先交图者获奖。</div>
        <details id="briefs"><summary>未来七天 · 题单与加分规则</summary><div id="week"></div></details>
        <div id="dayStatus" role="status"></div><section id="yesterday"></section>
        <div class="dayBar">今日榜单 <button id="refreshDaily" class="plain">刷新</button></div>
        <div id="dayRows"></div><button id="withdrawDaily" hidden>撤下我的每日赛作品</button>`);
      const status=$('dayStatus'),rows=$('dayRows'),start=$('enterDaily'),off=$('withdrawDaily');
      const warning=notice();
      warning.hidden=true;
      $('dailyModes').after(warning);
      $('freeChoice').onclick=e=>practice(null,e);
      let fetching=false,loaded=false;
      async function load(action='today'){
        if(fetching)return;
        fetching=true;
        if(!loaded){
          $('briefName').textContent='正在获取今日命题…';
          start.disabled=true;status.textContent='';
        }
        try{
          const {brief,mine,rows:list,winner,prior}=await post(action);
          if(!rows.isConnected)return;
          $('briefDate').textContent=brief.day.replaceAll('-','.')+'   /   15 × 17';
          $('briefName').textContent=brief.title;
          $('briefStory').textContent=brief.story;
          $('brief').style.setProperty('--dayColor',brief.color);
          $('briefRule').textContent=brief.rule;
          warning.hidden=brief.rules!==3;
          const week=$('week');week.replaceChildren();
          for(let i=0;i<7;i++){
            const date=new Date(Date.parse(brief.day+'T00:00Z')+i*86400000).toISOString().slice(0,10);
            const topic=SnakeGame.brief(date);
            const line=el('button','');line.onclick=e=>practice(topic.metric,e);line.append(el('small',date.slice(5)),el('b',topic.title),el('span',topic.rule));
            week.append(line);
          }
          loaded=true;start.disabled=false;start.textContent='参加今日竞赛';start.onclick=()=>play(brief);
          status.textContent=mine?'我的作品 · '+mine.points+' 分 · 第 '+mine.rank+' 名':'';
          off.hidden=!mine&&!prior;
          const prev=$('yesterday');prev.replaceChildren();
          if(winner){
            const info=el('div','');
            info.append(el('small','昨日优胜 · '+winner.brief.title),el('b',winner.name+'　'+winner.points+' 分'));
            const img=el('img','');img.alt='昨日优胜作品';
            const canvas=document.createElement('canvas');canvas.width=260;canvas.height=174;
            const c=canvas.getContext('2d');c.fillStyle='#f9f6e9';c.fillRect(0,0,260,174);
            c.fillStyle='#252752';
            for(let i=0;i<5;i++)for(const x of [i*12,248-i*12])c.fillRect(x,48+((i+1)*31%72),11,174);
            c.strokeStyle='#ff573a';c.lineWidth=2;c.strokeRect(61,4,138,166);
            c.strokeStyle='#393fe2';c.lineWidth=4;
            for(const [x,y,a,b] of winner.drawing.edges){c.moveTo(67+x*9,15+y*9);c.lineTo(67+a*9,15+b*9);}
            c.stroke();img.src=canvas.toDataURL();prev.append(img,info);
          }
          rows.replaceChildren();let rank;
          list.forEach((row,i)=>{
            if(!i||list[i-1].points!==row.points)rank=i+1;
            const line=el('div','',row.me?'myDay':'');
            line.append(el('span','#'+rank),el('bdi',row.name),el('span',row.points+' 分'));rows.append(line);
          });
          if(!list.length)rows.textContent='今天还没人交图，第一名等你来。';
        }catch(e){
          if(!status.isConnected)return;
          status.textContent=e.message;
          if(!loaded){
            $('briefName').textContent='暂未取得今日命题';
            start.disabled=false;start.textContent='重新获取命题';start.onclick=()=>load();
          }
        }
        finally{fetching=false;}
      }
      $('refreshDaily').onclick=()=>load();
      off.onclick=()=>{if(confirm('撤下今、昨日的参赛作品和分数？'))load('withdraw');};
      if(location.protocol==='file:')return practice();
      load();
    }
    function practiceResult(g,preview){
      const title=g.practice.title,metric=g.practice.metric,bonus=g.designBonus(metric),points=g.score+bonus;
      const key=practiceKey(metric,g.segmented);
      const record=Math.max(read(key,0),points);
      save(key,record);
      $('matchResult').textContent=title+' · 加分 +'+bonus+' · 练习 '+points+' 分';
      showHits(g);
      $('publish').hidden=true;
      $('entryHint').textContent=(g.practice.segmented&&!g.segmented?'旧制最佳 ':'本题最佳 ')+record+' 分 · 自由练习不计入每日榜';
      const input=$('handle');input.value=read('nickname','');
      $('entry').onsubmit=e=>e.preventDefault();
      input.oninput=()=>preview(input.value.trim(),null);input.oninput();
    }
    function dailyResult(g,preview,remember){
      const form=$('entry'),handle=$('handle'),button=$('publish'),hint=$('entryHint');
      const extra=g.designBonus(g.daily.metric),points=g.score+extra;
      const detail=$('matchResult');
      detail.textContent=g.daily.title+' · 设计加分 +'+extra+' · 竞赛分 '+points;
      showHits(g);
      const receipt=g.historyReplay?.receipt;
      handle.value=receipt?.name||read('dailyName',read('nickname',''));
      let mine=receipt,checking=!!g.reopened,closed=false,dirty=false,sending=false;
      function update(){
        const name=handle.value.normalize('NFKC').trim();
        const signed=mine&&name===mine.name;
        const best=mine&&mine.points>=points;
        button.disabled=sending||closed||Boolean(signed&&best);
        button.textContent=sending?'交图中…':closed?'已截止':signed&&best?(receipt||g.submitted?'已交图':'已留最佳'):
          best&&name?'改名':'交图';
        hint.textContent=closed?(receipt?'交图时第 '+receipt.rank+' 名 · 本题已截止':'本题已截止，仍可保存作品。'):
          mine&&best&&!signed?'改名会更新今日榜署名，保留最高分和原图。':
          mine?(checking?'交图时':'今日')+'第 '+mine.rank+' 名 · 最高 '+mine.points+' 分'+
            (mine.points>points?' · 保留最高分作品':'')+(checking?' · 核对中…':''):
          checking?'正在核对每日榜…':'交图公开昵称、竞赛分和路线图。仅参加每日赛。';
        preview(name,mine?{...mine,score:mine.points,historical:checking||closed}:null);
      }
      handle.oninput=()=>{dirty=true;update();};update();
      if(checking)post('today').then(response=>{
        if(!form.isConnected||sending||!checking)return;
        checking=false;
        closed=response.brief.day!==g.daily.day;
        mine=closed?receipt:response.mine;
        if(!closed&&!mine&&receipt)remember(null);
        if(!dirty&&mine)handle.value=mine.name;
        update();
      }).catch(()=>{
        if(form.isConnected&&checking&&!sending)hint.textContent=receipt?
          '交图时第 '+receipt.rank+' 名 · 暂时无法刷新排名':'每日榜暂时连不上，可联网后重试。';
      });
      form.onsubmit=async e=>{
        e.preventDefault();if(button.disabled)return;
        const name=handle.value.trim().normalize('NFKC');
        if(!name){hint.textContent='先给作品签个名。';handle.focus();return;}
        const {cols,rows,rules,seed,moves,score,bonusCount}=g;
        checking=false;sending=true;
        button.disabled=handle.disabled=true;hint.textContent='正在核对走法…';
        try{
          const result=await post('enter',{day:g.daily.day,name,game:{cols,rows,rules,seed,moves,score,bonusCount}});
          mine=result.mine;g.submitted=true;
          remember({name:mine.name,rank:mine.rank,points:mine.points});
          save('dailyName',mine.name);
          if(!form.isConnected)return;
          sending=handle.disabled=false;handle.value=mine.name;update();
        }catch(e){sending=button.disabled=handle.disabled=false;hint.textContent=e.message;}
      };
    }
    function client(){
      panel('client','甲方又改需求了','返回首页',`
        <section id="brief"><span>第 12 步 / 紧急变更</span><h3>再转九十度。</h3>「我想看一眼国际化的方向。」</section>
        <p>第 12 步开始，之后每 28 步，甲方会把图纸顺时针转 90°。变更时短暂停步。按屏幕上看到的方向走。</p>
        <button id="redraft" class="primary">收到，今晚交图</button>`);
      $('redraft').onclick=()=>play();
    }
    async function ghosts(){
      panel('ghosts','悬赏挑战','返回特别对战',`
        <p>与一位授权公开走法的榜上玩家同图开跑。超过对方的最终分，解锁「猎榜人」。</p>
        <div id="ghosts">正在寻找对手…</div><button id="hideGhost" hidden>撤下我的回放</button>
        <p class="dayNote">想当擂主？用单人局刷新全球榜后，在结算页点「开放悬赏」。可随时撤下。</p>`);
      const list=$('ghosts'),hide=$('hideGhost');
      try{
        const {rows,mine}=await post('ghosts');
        if(!list.isConnected)return;
        list.textContent='';hide.hidden=!mine;
        hide.onclick=async()=>{
          hide.disabled=true;
          try{await post('hideGhost');if(list.isConnected)ghosts();}
          catch(e){hide.disabled=false;hide.textContent='撤下失败，点此重试';}
        };
        const message=el('div','');
        message.setAttribute('role','status');
        for(const p of rows.filter(p=>!p.me)){
          const button=el('button',p.name+' · '+p.score+' 分'),label=el('b','挑战 →');
          button.append(label);list.append(button);
          button.onclick=async()=>{
            message.remove();label.textContent='加载中…';button.disabled=true;
            try{
              const rival=await post('ghost',{work:p.work});
              if(list.isConnected&&!duel.ghost(rival))throw new Error('回放无法读取');
            }catch(e){
              button.disabled=false;label.textContent='重试 →';
              message.textContent=e.message;button.after(message);
            }
          };
        }
        if(!list.childElementCount)list.textContent='暂时没有其他擂主。';
      }catch(e){
        const retry=el('button','重新寻找对手');
        retry.onclick=ghosts;list.replaceChildren(e.message,retry);
      }
    }
    function offerGhost(g,root){
      if(g.rules!==2||g.race||g.daily||!g.score||!root?.isConnected||root.querySelector('#offerGhost'))return;
      const button=el('button','开放悬赏','plain');button.id='offerGhost';button.type='button';
      button.onclick=async()=>{
        if(!confirm('允许其他玩家读取这局的随机种子和每一步走法来挑战你？可在「特别对战 → 悬赏」撤下。'))return;
        const {cols,rows,seed,moves,score,rules}=g;button.disabled=true;
        try{await post('publishGhost',{game:{cols,rows,seed,moves,score,rules}});button.textContent='已开放悬赏';}
        catch(e){button.disabled=false;if(root.isConnected)$('entryHint').textContent=e.message;}
      };
      root.append(button);
    }
    return {post,daily,dailyResult,client,play,ghosts,offerGhost,practice,practiceResult,themes,bccLine};
  };
})();
