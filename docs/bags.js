(() => {
  'use strict';
  const items=Object.freeze([
    {id:'shades',name:'甲方墨镜',metric:'turns',major:'需求变更系',task:'连续改稿，拐够 6 个弯',quip:['甲方说方案不够亮。','你默默摘下了他的墨镜。']},
    {id:'crown',name:'学分皇冠',metric:'height',major:'垂直升学系',task:'爬高 6 层，挑战新学历',quip:['面试官只问了一句，','「最底下那顶帽子是哪儿的？」']},
    {id:'bow',name:'答辩领结',metric:'gifts',major:'消费美学系',task:'吃到 4 件普通道具',quip:['她说「谢谢老公」。','系统提示：这是一条群发消息。']},
    {id:'halo',name:'免改光环',metric:'reuse',major:'方案复用系',task:'重访 8 格，原地交稿',quip:['导师说这版不用改。','他刚刚打开的是上一版。']},
    {id:'pencil',name:'通宵铅笔',metric:'line',major:'直线速写系',task:'画出至少 4 格长的直线',quip:['别人画到凌晨四点。','你画了一条凌晨四点的地平线。']},
    {id:'veil',name:'第一学历遮羞布',rarity:'SSR',metric:'height',major:'简历立面改造系',task:'架空首层，纵向跨越 9 层',quip:['装备后，简历自动从','研究生阶段开始。']},
    {id:'blackcard',name:'创始人黑卡',rarity:'SSR',metric:'gifts',major:'家族授信系',task:'刷满 6 件普通道具，账单寄回家',quip:['持卡人与你不同姓时，','请联系父亲。']},
    {id:'license',name:'薛定谔的结婚证',rarity:'UR',metric:'reuse',major:'量子婚姻系',task:'重访 8 格，观测两次婚姻状态',quip:['观察直播间时，','婚姻关系发生坍缩。']},
    {id:'fund',name:'人力资本投资组合',rarity:'UR',metric:'turns',major:'家庭资产配置系',task:'转向 9 次，分散就业风险',quip:['本产品不保本，不保收益，不保就业。','家长已阅读并同意。']}
  ].map(Object.freeze));
  const pixels={
    shades:['#################','.##ww#######ww##.','.##wbb##.##wbb##.','..#bbb#...#bbb#..','..#####...#####..'],
    crown:['.......##.......','.##...#yy#...##.','#yy#..#yw#..#yy#','.##y##ywwy##y##.','.#yyyyyyyyyyyy#.','..#yyyr##ryyy#..','..#oyyr##ryyo#..','..############..','..#yyyyyyyyyy#..','..############..'],
    bow:['..###......###..','.#rrr##..##rrr#.','#rwwrrr##rrrwwr#','#rrrro####orrrr#','#roo##rrrr##oor#','#rrrro####orrrr#','.#rrr##..##rrr#.','..###......###..'],
    halo:['.....######.....','..###wwwwww###..','.#bww######wwb#.','#bw##......##wb#','#bw##......##wb#','.#bww######wwb#.','..###wwwwww###..','.....######.....'],
    pencil:['..........##.','.........#rr#','........#wrr#','.......#yw##.','......#yyo#..','.....#yyo#...','....#yyo#....','...#yyo#.....','..#yyo#......','.#www#.......','.#ww#........','####.........'],
    veil:[
      '.################.',
      '#oyyyyyyyyyyyyyyo#',
      '.################.',
      '..#lpvplpvplpvp#..',
      '..#lpvplpvplpvp#..',
      '..#lppvllpvplpp#..',
      '..#plppvlppvlpl#..',
      '..#pplpvplppvll#..',
      '.#vplppvlppvpllp#.',
      '.#vplppvlppvpllp#.',
      '.#yyppyyppyyppyy#.',
      '.#oo##oo##oo##oo#.',
      '..##..##..##..##..'
    ],
    blackcard:[
      '.################.',
      '#yyyyyyyyyyyyyyyy#',
      '#y#dd#########w#o#',
      '#y##dd#######wywo#',
      '#y#yyy#d######w#o#',
      '#y#owo#d########o#',
      '#y#yyy##d#######o#',
      '#y#######dd#####o#',
      '#y#yy#yy#yy#yy##o#',
      '#oooooooooooooooo#',
      '.################.'
    ],
    license:[
      '.#######..#######.',
      '#rrrrrrr##rrrrrrr#',
      '#rwwwwww#rwwwwwwr#',
      '#rwrwwrw#rwwyywwr#',
      '#rwrrrrw#rwywwywr#',
      '#rwwrrww#rwwwywwr#',
      '#rwwwwww#rwwywwwr#',
      '#rwyyyww#rwwwwwwr#',
      '#rwwwwww#rwwywwwr#',
      '#rrrrrrr##rrrrrrr#',
      '.#######yy#######.',
      '........##........'
    ],
    fund:[
      '......######......',
      '.....#yyyyyy#.....',
      '.....#o####o#.....',
      '.################.',
      '#oooooyyyyyyooooo#',
      '#o##############o#',
      '#o#dddddddggggd#o#',
      '#o#dddgddddgggd#o#',
      '#o#ddgdgddgdggd#o#',
      '#o#dgdddggddddd#o#',
      '#o#gddddddddddd#o#',
      '#o##############o#',
      '#oooooyyyyyyooooo#',
      '.################.'
    ]
  };
  const palette={'#':'#171635',r:'#f34d58',b:'#44bafa',w:'#fffdec',o:'#f08e24',y:'#ffdc49',
    l:'#ead7ff',p:'#a65afb',v:'#5c2bb3',d:'#37386c',g:'#59f59a'};
  const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const link=item=>'https://thegllrf.github.io/snake-skyline/#practice='+item.metric;
  let io,state,seen;
  function persist(){
    try{io.save('bags',{...state,owned:[...state.owned]})}catch{}
    if(typeof window!=='undefined')window.dispatchEvent(new Event('bagschange'));
  }
  function init(config){
    io=config;seen=new WeakSet();
    let raw;
    try{raw=io.read('bags',null)}catch{}
    const owned=items.filter(i=>Array.isArray(raw?.owned)&&raw.owned.includes(i.id)).map(i=>i.id);
    const bags=Number.isSafeInteger(raw?.bags)?raw.bags:1;
    // A full first-edition album could not bank any unopened bags.
    const upgrade=raw&&!raw.edition&&owned.length===5&&items.slice(0,5).every(i=>owned.includes(i.id));
    state={edition:2,owned,bags:Math.max(upgrade?1:0,Math.min(items.length-owned.length,bags)),
      first:raw?.first||'',degree:raw?.degree===true,theme:raw?.theme||''};
    if(!raw||upgrade)persist();
  }
  const count=()=>state?.bags||0;
  const has=id=>!!state?.owned.includes(id);
  function record(game){
    if(!state||!['over','won'].includes(game?.state)||seen.has(game))return 0;
    seen.add(game);
    const today=day(),before=count(),brief=game.daily;
    if(state.first!==today){state.first=today;state.bags++}
    if(!state.degree&&game.score>=10){state.degree=true;state.bags++}
    if(!game.practice&&!brief?.practice&&brief?.day===today&&state.theme!==today&&
        typeof game.designBonus==='function'&&game.designBonus(brief.metric)>=2){
      state.theme=today;state.bags++;
    }
    state.bags=Math.min(state.bags,items.length-state.owned.length);
    persist();
    return count()-before;
  }
  function draw(){
    const pool=items.filter(i=>!has(i.id));
    if(!count()||!pool.length)return null;
    const item=pool[Math.floor(Math.random()*pool.length)];
    state.owned.push(item.id);state.bags--;persist();
    return item;
  }
  function icon(c,id,x,y,w,h){
    const rows=pixels[id];
    if(!rows||w<=0||h<=0)return;
    const scale=Math.min(w/rows[0].length,h/rows.length),size=Math.floor(scale)||scale;
    const left=Math.round(x-size*rows[0].length/2),top=Math.round(y-size*rows.length/2);
    c.save();
    rows.forEach((row,j)=>[...row].forEach((ch,i)=>{
      if(ch==='.')return;
      c.fillStyle=palette[ch];c.fillRect(left+i*size,top+j*size,size,size);
    }));
    c.restore();
  }
  function letter(item){
    const canvas=document.createElement('canvas');
    canvas.width=960;canvas.height=1200;
    const c=canvas.getContext('2d'),ink='#191834',red='#d73132';
    const ur=item.rarity==='UR',ssr=item.rarity==='SSR';
    const blue=ur?'#962743':ssr?'#6327a3':'#3947bd';
    function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    function label(text,x,y,px,color=ink,font='sans-serif',max=810){
      c.fillStyle=color;c.font='900 '+px+'px '+font;c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y,max);
    }
    box(0,0,960,1200,'#fff6da');
    for(let i=0;i<960;i+=36)box(i,0,1,1200,'#eae2cb');
    for(let i=0;i<1200;i+=36)box(0,i,960,1,'#eae2cb');
    for(const [inset,width] of [[24,7],[40,2]]){
      c.strokeStyle=ink;c.lineWidth=width;c.strokeRect(inset,inset,960-inset*2,1200-inset*2);
    }
    const no=n=>String(n).padStart(2,'0');
    label('蛇  蛇  建  筑  学  院     /     '+no(items.indexOf(item)+1)+'  OF  '+no(items.length),480,104,35,blue);
    box(83,145,794,5,ink);
    label('录 取 通 知 书',480,225,87,ink,'serif');
    label('A D M I S S I O N     L E T T E R',480,310,31,blue,'monospace');
    box(105,360,750,303,ink);box(111,366,738,291,ur?'#ffe39c':ssr?'#e3d3ff':'#c4d9ff');
    for(let i=0;i<25;i++){
      const h=18+((i*37)%52)+(Math.abs(12-i)>9?66:0);
      box(111+i*29,657-h,29,h,ur?'#f6b967':ssr?'#c3a4ef':'#a0b9ed');
    }
    for(const [x,y] of [[187,454],[746,533],[260,560],[680,422]]){
      box(x-4,y-20,8,40,'#fffde2');box(x-20,y-4,40,8,'#fffde2');
    }
    icon(c,item.id,480,508,420,235);
    if(item.rarity){
      box(111,366,123,60,blue);
      label(item.rarity,173,397,42,'#fff7d8','monospace');
    }
    c.save();c.translate(782,379);c.rotate(-.15);c.strokeStyle=red;c.lineWidth=7;
    c.strokeRect(-85,-43,170,86);label('录 取',0,0,48,red,'serif');c.restore();
    label('恭喜你被「'+item.major+'」录取',480,723,44);
    label('入学装备 · '+item.name,480,802,50,blue);
    item.quip.forEach((line,i)=>label(line,480,890+i*57,42));
    box(84,1004,792,4,ink);
    label('入学作业   /   '+item.task,480,1055,36,red);
    label(link(item),480,1113,25,blue,'monospace');
    return canvas.toDataURL('image/png');
  }
  function el(tag,cls,text){
    const node=document.createElement(tag);node.className=cls;
    if(text!=null)node.textContent=text;return node;
  }
  function button(cls,text,fn){
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  function reveal(root,item,animate,scroll=0){
    const div=el('div','bagResult'+(animate?' bagFresh':''));
    const title=(item.rarity?item.rarity+' · ':'')+item.name;
    const image=el('img','bagLetter');
    image.alt='录取通知书 · '+item.major+' · '+title+'。'+item.quip.join('')+' 入学作业，'+item.task;
    let url;
    try{url=letter(item);image.src=url}catch{}
    const info=el('div','bagTip','已收入换装 · '+title);info.setAttribute('role','status');
    const actions=el('div','bagRow');
    const save=button('','保存通知书',()=>{
      if(save.disabled)return;
      save.disabled=true;setTimeout(()=>{save.disabled=false},800);
      const a=document.createElement('a');a.download='snake-'+item.id+'.png';a.href=url;
      div.append(a);a.click();a.remove();info.textContent='手机也可以长按通知书保存。';
    });
    const copy=async()=>{
      try{await navigator.clipboard.writeText(link(item));info.textContent='练习链接已复制，发给同学试试。'}
      catch{window.prompt('复制练习链接',link(item))}
    };
    const share=button('primary','发给同学',async()=>{
      const text='我被蛇蛇建筑学院的'+item.major+'录取了，领到「'+title+'」！你来试试 '+item.task+'。';
      try{
        if(navigator.share){
          const data={title:'蛇蛇建筑学院录取通知书',text,url:link(item)};
          if(url&&navigator.canShare){
            const bytes=Uint8Array.from(atob(url.split(',')[1]),ch=>ch.charCodeAt(0));
            const file=new File([bytes],'snake-'+item.id+'.png',{type:'image/png'});
            const withFile={...data,files:[file]};
            if(navigator.canShare(withFile))data.files=[file];
          }
          await navigator.share(data);return;
        }
      }catch(e){if(e.name==='AbortError')return}
      await copy();
    });
    if(url)actions.append(save);
    actions.append(share);
    const more=el('div','bagRow');
    more.append(button('plain','复制链接',copy),button('plain','去练习 →',e=>io.practice(item.metric,e)),
      button('plain',animate&&count()?'再拆一袋':'看收藏',()=>shelf(root,scroll)));
    div.append(url?image:el('p','',image.alt),info,actions,more);
    root.replaceChildren(div);
    document.getElementById('panel').scrollTop=0;
  }
  function shelf(root,scroll=0){
    root.replaceChildren();
    if(count()){
      const stage=el('div','bagStage');
      const packet=button('bagEnvelope',null,()=>{
        if(packet.disabled)return;
        packet.disabled=true;
        const item=draw();
        if(!item)return shelf(root);
        stage.classList.add('bagOpening');
        setTimeout(()=>{if(stage.isConnected)reveal(root,item,true)},matchMedia('(prefers-reduced-motion:reduce)').matches?0:730);
      });
      packet.id='openBag';packet.setAttribute('aria-label','拆开档案袋，还剩 '+count()+' 袋');
      packet.innerHTML='<span class="bagPaper">录取通知书</span><span class="bagFace"><b>入 学 档 案</b><small>SNAKE  /  ARCHITECTURE</small><i>机密</i></span><span class="bagFlap"></span><span class="bagSeal">蛇</span>';
      stage.append(packet,el('div','bagPrompt','点一下拆封 · 剩 '+count()+' 袋'));
      root.append(stage);
    }else root.append(el('div','bagHeadline',state.owned.length===items.length?'九系联读，教务处已报警！':'档案袋已拆完'));
    const caption=el('div','bagAlbum','录取图鉴');
    caption.append(el('span','',state.owned.length+' / '+items.length));
    root.append(caption);
    const grid=el('div','bagShelf');
    for(const item of items){
      const got=has(item.id);
      const tile=button('bagSlot',null,()=>reveal(root,item,false,document.getElementById('panel').scrollTop));
      tile.disabled=!got;tile.dataset.item=item.id;
      if(item.rarity){
        tile.dataset.rarity=item.rarity;
        tile.append(el('b','bagRank',item.rarity));
      }
      if(got){
        const canvas=el('canvas','');canvas.width=160;canvas.height=100;
        icon(canvas.getContext('2d'),item.id,80,50,144,88);
        tile.append(canvas);
      }else tile.append(el('span','','?'));
      tile.append(el('small','',item.name));
      grid.append(tile);
    }
    root.append(grid,el('div','bagTip',state.owned.length===items.length?'点饰品重看通知书，回到换装就能戴上。':
      '首次登录送 1 袋。每天首局、首次毕业、当日正式主题赛设计加分满 2 分，各送 1 袋。全程免费，集齐前不重复。'));
    document.getElementById('panel').scrollTop=scroll;
  }
  function open(){
    io.panel('bags','档案袋','返回换装','<section id="bags"></section>');
    shelf(document.getElementById('bags'));
  }
  const api={init,record,open,has,count,items,icon};
  if(typeof window!=='undefined')window.Bags=api;
  if(typeof module!=='undefined'&&module.exports)module.exports={...api,draw,link};
})();
