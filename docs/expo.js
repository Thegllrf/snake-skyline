(() => {
  'use strict';
  const base = 'https://snake-skyline-scores.handymedal256.chatgpt.site';
  const errors = {
    stale:'这组作品已更新或过期，请重新取图。',
    duplicate:'本周已给这件作品投过票。刷新看看最新结果。',
    self:'自己的作品留给同行打分吧。',
    limit:'投票有点快。每分钟最多 10 票，每周最多 30 票。',
    unavailable:'暂时联系不上展厅，请稍后重试。'
  };
  const tabs = {gallery:'看展',blind:'匿名盲审',awards:'上周获奖'};
  const el = (tag,cls,text) => {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    if (text!=null) node.textContent=text;
    return node;
  };
  const button = (cls,text,fn) => {
    const b=el('button',cls,text);
    b.type='button';
    b.onclick=fn;
    return b;
  };
  const date = t => {
    const d=new Date(t+8*3600000);
    return (d.getUTCMonth()+1)+' 月 '+d.getUTCDate()+' 日';
  };

  // Equal scales in both axes, equal palette for both anonymous entries.
  // The skyline frames a single, unaltered set of undirected board edges.
  function print(edges,number,blind=false) {
    const frame=el('div','exPrint');
    const canvas=el('canvas');
    canvas.width=720;canvas.height=450;
    frame.append(canvas,el('span','exTag',number));
    const c=canvas.getContext('2d');
    if (!c) return frame;
    const palettes=[
      ['#22205e','#7c5bb4','#ffa08d','#ffeb6e','#15183f'],
      ['#102c53','#177796','#8adecb','#fff7a8','#0a254d'],
      ['#332054','#914578','#ffae6b','#a9ffe7','#251943']
    ];
    const [sky,dusk,sun,line,ink]=palettes[blind?0:edges.length%3];
    const g=c.createLinearGradient(0,0,0,450);
    g.addColorStop(0,sky);g.addColorStop(.66,dusk);g.addColorStop(1,sun);
    c.fillStyle=g;c.fillRect(0,0,720,450);
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
    for(let x=0;x<720;x+=36)rect(x,0,1,450,'#ffffff21');
    for(let y=0;y<450;y+=36)rect(0,y,720,1,'#ffffff21');
    for(let i=0;i<25;i++){
      const x=(i*149+42)%709,y=(i*71+67)%295;
      rect(x,y,3,3,'#fff2b4');
      if(!(i%4)){rect(x-5,y,13,2,'#fff2b4');rect(x,y-5,2,13,'#fff2b4')}
    }
    c.fillStyle='#ffe9af';
    c.beginPath();c.arc(627,77,35,0,Math.PI*2);c.fill();
    for(let i=0;i<30;i++){
      const x=i*24, y=406-(i*73%47)-Math.max(0,6-Math.min(i,29-i))*20;
      rect(x,y,25,450-y,ink+'68');
      if(i%4===2)rect(x+9,y-22,4,23,ink+'68');
    }
    for(const [x,w,y] of [[-8,63,172],[50,52,254],[102,30,324],[585,40,311],[625,53,194],[678,45,237]]){
      rect(x,y,w,450-y,ink);
      rect(x+6,y-12,w-12,13,ink);
      if(w>52)rect(x+19,y-55,4,44,ink);
      for(let j=y+13;j<420;j+=17)
        for(let i=x+8;i<x+w-6;i+=12)
          if((i*7+j*13)%17<8)rect(i,j,5,7,(i+j)%3?'#fbc79a':'#8883c8');
    }
    for(let i=0;i<36;i++){
      const y=403+((i*7)%18);
      rect(i*20,y,21,450-y,ink);
    }
    rect(0,435,720,3,'#ffffff24');
    if(!edges.length)return frame;
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const [x,y,u,v] of edges){
      x0=Math.min(x0,x,u);x1=Math.max(x1,x,u);
      y0=Math.min(y0,y,v);y1=Math.max(y1,y,v);
    }
    const scale=Math.min(416/Math.max(1,x1-x0),295/Math.max(1,y1-y0));
    const sx=x=>360+(x-(x0+x1)/2)*scale;
    const sy=y=>216+(y-(y0+y1)/2)*scale;
    c.lineCap='round';c.lineJoin='round';c.beginPath();
    for(const [x,y,u,v] of edges){c.moveTo(sx(x),sy(y));c.lineTo(sx(u),sy(v))}
    c.strokeStyle=ink+'bc';c.lineWidth=14;c.stroke();
    c.strokeStyle=line;c.lineWidth=8;c.stroke();
    for(const [x,y] of [[131,48],[589,48],[131,384],[589,384]]){
      rect(x,y,x<360?18:-18,3,'#ffffffae');rect(x,y,3,y<216?18:-18,'#ffffffae');
    }
    return frame;
  }

  window.makeExpo=({panel,playerKey,onAward})=>{
    let session;
    const online=location.protocol==='https:'||['127.0.0.1','localhost'].includes(location.hostname);
    async function request(action,fields={},controller=new AbortController()){
      const timeout=setTimeout(()=>controller.abort(),8000);
      try{
        const response=await fetch(base+'/api/expo',{method:'POST',credentials:'omit',cache:'no-store',
          referrerPolicy:'no-referrer',signal:controller.signal,
          body:JSON.stringify({action,key:playerKey(),...fields})});
        const data=await response.json();
        if(!response.ok)throw new Error(data.error);
        return data;
      }finally{clearTimeout(timeout)}
    }
    function report(result){
      const mine={won:!!result.won,awards:result.awards||[]};
      if(mine.won)onAward?.(mine);
      return mine;
    }
    async function status(){
      if(online)try{return report(await request('status'))}catch{}
      return {won:false,awards:[]};
    }

    function open(tab='gallery'){
      session?.abort();
      panel('expo','全球建筑双年展','返回','<section id="expo"></section>');
      const root=document.getElementById('expo');
      const nav=el('nav','exNav'), body=el('div','exBody'), notice=el('div','exNotice');
      nav.setAttribute('aria-label','展厅导航');
      notice.setAttribute('role','status');
      root.append(nav,notice,body);
      for(const [id,label] of Object.entries(tabs)){
        const b=button('exTab',label,()=>load(id));
        b.dataset.expo=id;
        nav.append(b);
      }
      function heading(title,note){
        const h=el('div','exHeadline');
        h.append(el('h3','',title),el('span','',note));
        body.append(h);
      }
      function empty(title,hint,text,fn){
        const div=el('div','exEmpty');
        div.append(el('b','',title),el('p','',hint));
        if(fn)div.append(button('exGo',text,fn));
        body.append(div);
      }
      function view(work){
        if(typeof window.viewPortfolio==='function')window.viewPortfolio(work,base);
      }
      function piece(item,index,picked){
        const card=el('article','exCard'+(picked?' exPicked':''));
        const poster=button('exPreview',null,()=>view(item));
        poster.setAttribute('aria-label','查看 '+item.name+' 的作品');
        poster.append(print(item.edges,index));
        const caption=el('div','exCaption'), team=el('div','exTeam');
        team.append(el('bdi','exName',item.name),el('span','exScore',item.score+' 分'));
        caption.append(team);
        if(picked)caption.append(el('span','exRibbon','你的选择'));
        card.append(poster,caption);
        return card;
      }
      function setBusy(disabled) {
        for(const b of body.querySelectorAll('button[data-vote]')){
          b.disabled=disabled||b.dataset.lock==='true';
        }
      }
      async function cast(action,fields,success){
        session?.abort();
        const current=session=new AbortController();
        setBusy(true);notice.textContent='正在交票…';
        try{
          const data=await request(action,fields,current);
          if(!root.isConnected||session!==current)return;
          notice.textContent='';success(data);
        }catch(e){
          if(!root.isConnected||session!==current)return;
          notice.textContent=errors[e.message]||'交票结果暂未确认，请刷新查看。';
          notice.append(button('exRetry','刷新',()=>load(tab)));
        }finally{if(session===current)setBusy(false)}
      }
      function gallery(data){
        heading('全球展厅',data.total+' 件在展 · 本周获票排序');
        if(!data.works.length){
          empty(data.total?'这一页撤展了':'首展虚位以待','上榜时公开作品，就会自动入展。',
            data.total?'回到第一页':'刷新展厅',()=>load('gallery'));
          return;
        }
        const grid=el('div','exGrid');
        for(const [i,item] of data.works.entries()){
          const number=data.page*data.perPage+i+1;
          const card=piece(item,String(number).padStart(2,'0'));
          const row=el('div','exBottom');
          const counts=el('span','exVotes');
          const like=button('exLike',null,()=>cast('like',{week:data.week,work:item.work},r=>update(r.works[0])));
          like.dataset.vote='like';
          function update(w){
            counts.textContent='盲审 '+w.wins+' 票';
            like.dataset.lock=String(w.mine||w.voted);
            like.disabled=w.mine||w.voted;
            like.textContent=w.mine?'本人 · '+w.likes:w.voted?'已投 · '+w.likes:'♡ '+w.likes;
            like.setAttribute('aria-label',w.name+'，'+w.likes+' 个赞'+(w.mine?'，自己的作品':w.voted?'，已投票':'，点赞'));
          }
          update(item);row.append(counts,like);card.append(row);grid.append(card);
        }
        body.append(grid);
        if(data.total>data.perPage){
          const pages=el('div','exPages'), n=Math.ceil(data.total/data.perPage);
          const prev=button('','上一页',()=>load('gallery',data.page-1)),next=button('','下一页',()=>load('gallery',data.page+1));
          prev.disabled=!data.page;next.disabled=data.page+1>=n;
          pages.append(prev,el('span','',(data.page+1)+' / '+n),next);body.append(pages);
        }
        body.append(el('div','exNote','点图看完整作品。盲审和点赞合计，每件作品每周限投一票。'));
      }
      function blind(data){
        heading('这两栋，哪栋值得盖？','投票后揭晓作者和分数');
        if(!data.pair){
          empty(data.limited?'本周评审已交卷':'还凑不齐一组','只抽取他人公开且你本周没投过的作品。','去展厅看看',()=>load('gallery'));
          return;
        }
        const grid=el('div','exPair');
        for(const [i,edges] of data.pair.choices.entries()){
          const letter=i?'B':'A';
          const pick=button('exChoice',null,()=>cast('vote',{token:data.pair.token,side:i,week:data.week},r=>{
            body.replaceChildren();heading('评审揭晓','点击作品看大图');
            const reveal=el('div','exPair');
            r.works.forEach((item,index)=>reveal.append(piece(item,index?'B':'A',index===i)));
            body.append(reveal,button('exGo','下一组 →',()=>load('blind')));
          }));
          pick.dataset.vote='blind';pick.dataset.side=String(i);
          pick.append(print(edges,letter,true),el('span','exChoose','投给 '+letter));
          grid.append(pick);
        }
        body.append(grid,el('div','exNote','两张图采用相同配色，路线等比例展示。选定后不能改票。'));
      }
      function awards(data){
        report(data);
        heading('上周获奖作品',date(data.week)+' — '+date(data.week+6*86400000));
        const list=el('div','exPrizes');
        for(const [i,award] of data.winners.entries()){
          const w=award.winner;
          const row=w?button('exPrize',null,()=>view(w)):el('div','exPrize');
          const details=el('div','exDetails');
          details.append(el('b','',award.title),el('span','',award.metric+(w?' · '+w.value+' '+award.unit:'')));
          row.append(el('span','exMedal','0'+(i+1)),details);
          if(w)row.append(el('bdi','exWinner',w.name),print(w.edges,''));
          else row.append(el('span','exVacant',award.withdrawn?'已撤展':'暂缺'));
          list.append(row);
        }
        body.append(list,el('div','exNote','北京时间周一零点换周。本周上榜或获票的作品参评，获奖解锁金色印章和限定皮肤。'));
      }
      async function load(next,page=0){
        session?.abort();
        const current=session=new AbortController();
        tab=Object.hasOwn(tabs,next)?next:'gallery';
        document.getElementById('panel').scrollTop=0;
        for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.expo===tab));
        notice.textContent='';
        body.replaceChildren();
        if(!online){
          empty('离线展厅暂未开放','请联网打开游戏网页版。');
          return;
        }
        body.append(el('div','exLoad','正在布展…'));
        try{
          const data=await request(tab,{page},current);
          if(session!==current||!root.isConnected)return;
          body.replaceChildren();
          ({gallery,blind,awards})[tab](data);
        }catch(e){
          if(session!==current||!root.isConnected)return;
          body.replaceChildren();
          empty('展厅暂时没开门',errors[e.message]||errors.unavailable,'重试',()=>load(tab,page));
        }
      }
      load(tab);
    }
    return {open,status};
  };
})();
