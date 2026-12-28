(() => {
  'use strict';
  // Each commission in the seven-day rotation has a free, purely cosmetic prop.
  const items=[
    ['radar','环线雷达','neck','reuse'],
    ['pulse','心电徽章','neck','bonus'],
    ['duck','鸭鸭泳圈','back','edge'],
    ['carton','离职纸箱','back','turns'],
    ['lunch','骑手外卖箱','back','line'],
    ['caps','叠叠学位帽','tail','height'],
    ['rocket','天使轮火箭','tail','gifts'],
    ['ring','单向婚戒','neck'],
    ['mute','群聊消音器','back'],
    ['ruler','双标卡尺','tail'],
    ['lock','亲友可见','tail'],
    ['shades','甲方墨镜','head'],
    ['crown','学分皇冠','head'],
    ['bow','答辩领结','neck'],
    ['halo','免改光环','head'],
    ['pencil','通宵铅笔','head'],
    ['veil','第一学历遮羞布','head',null,'SSR'],
    ['blackcard','创始人黑卡','neck',null,'SSR'],
    ['license','薛定谔的结婚证','tail',null,'UR'],
    ['fund','人力资本投资组合','back',null,'UR'],
    ['emperor','皇帝的作品集','back']
  ].map(([id,name,slot,metric,rarity])=>({id,name,slot,metric,rarity}));
  const catalog=new Map(items.map(item=>[item.id,item]));
  const extras=['ruler','ring','mute','lock'];
  const lines={
    ruler:'别人靠爹叫啃老，自己靠爹叫天使轮。',
    mute:'本群第一款安装在声源上的降噪设备。',
    ring:'婚是一个人结的，份子钱也是他随的。',
    lock:'自己的第一学历属于个人隐私。',
    rocket:'公司还没找到付费用户，直播间已经找到了。',
    radar:'搜索半径三公里。搜到了四个保安。',
    pulse:'探视权限不含转播权。家属群已关闭转发。',
    duck:'合租合同签了两个人。物业只登记到一个肺活量。',
    carton:'公司最满意的一版设计，是删掉他之后的组织架构图。',
    lunch:'高考志愿没敢填的学校，今天填在了送达地址。',
    caps:'最高学历逢人就讲，第一学历依法封存。',
    shades:'防止直视自己的实际水平。',
    bow:'整场答辩唯一有逻辑的部分是这个结。',
    crown:'教育投资回报率暂不支持显示负数。',
    halo:'已超出可修改范围。建议重新招生。',
    pencil:'建筑学院唯一比他有原创性的东西。',
    veil:'装备后，简历自动从研究生阶段开始。',
    blackcard:'持卡人与你不同姓时，请联系父亲。',
    license:'观察直播间时，婚姻关系发生坍缩。',
    fund:'本产品不保本，不保收益，不保就业。家长已阅读并同意。',
    emperor:'仅具备同等学历的人才可以看见里面的内容。'
  };
  const storage=window.SkylineProfiles?.key('trinkets')??'skyline.trinkets';
  const unlockKey=storage+'.emperor';
  let selected={},unlocked=false;
  try{
    unlocked=localStorage.getItem(unlockKey)==='1';
    const saved=JSON.parse(localStorage.getItem(storage));
    for(const {slot,id} of items)if(saved?.[slot]===id)selected[slot]=id;
  }catch{}
  function available(id){
    const item=catalog.get(id);
    if(id==='emperor')return unlocked;
    return !!(item&&(item.metric||extras.includes(id)||window.Bags?.has(id)));
  }
  function checkUnlock(){
    if(unlocked||selected.neck!=='ring'||selected.tail!=='caps')return;
    unlocked=true;
    try{localStorage.setItem(unlockKey,'1');}catch{}
  }
  checkUnlock();
  if(!unlocked&&selected.back==='emperor')delete selected.back;
  function persist(){
    try{localStorage.setItem(storage,JSON.stringify(selected));}catch{}
  }
  function toggle(id){
    const item=catalog.get(id);
    if(!item || !available(id))return;
    if(selected[item.slot]===id)delete selected[item.slot];
    else selected[item.slot]=id;
    checkUnlock();persist();
  }
  function clear(){selected={};persist();}
  function today(now=Date.now()){
    const day=new Date(now+8*3600000).toISOString().slice(0,10);
    const brief=window.SnakeGame.brief(day);
    return {title:brief.title,item:items.find(i=>i.metric===brief.metric)};
  }

  // Twenty-four square pixels per sprite. Each animation has only four cached
  // frames, shared by the wardrobe preview, the idle screen and the live board.
  const atlas=new Map();
  const ink='#131330',cream='#fff9d9',yellow='#ffda36',amber='#ff9026',
    pink='#ff5180',purple='#822e76',mint='#52ffb9',aqua='#57e6ff',blue='#354ace';
  function image(id,phase=0){
    const key=id+phase;
    if(atlas.has(key))return atlas.get(key);
    const tile=document.createElement('canvas');
    tile.width=tile.height=24;
    const c=tile.getContext('2d');
    const rect=(color,x,y,w=1,h=1)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    function box(color,x,y,w,h,b=1){
      for(let i=0;i<b;i++){
        const cut=b-i;
        rect(color,x+cut,y+i,w-2*cut);
        rect(color,x+cut,y+h-i-1,w-2*cut);
      }
      rect(color,x,y+b,w,h-2*b);
    }
    function star(x,y,col){
      rect(col,x-1,y,3);rect(col,x,y-1,1,3);rect(cream,x,y);
    }
    if(catalog.get(id)?.rarity){
      window.Bags?.icon?.(c,id,12,12,22,22);
    }else if(id==='emperor'){
      // Blank vellum, gilt rollers and an enamel university crest.
      box(ink,3,2,17,20,2);rect('#eab067',5,4,14,16);
      rect('#fff0c4',5,5,13,14);rect('#fffef0',6,6,11,12);
      for(const y of [1,17]){
        box(ink,1,y,21,6,2);box(amber,2,y+1,19,4);
        rect(yellow,4,y+1,14,2);rect(cream,5,y+1,10);
        rect('#99512d',4,y+2,1,3);rect('#99512d',18,y+2,1,3);
      }
      rect(ink,11,12,11,6);rect(ink,12,18,9,2);rect(ink,14,20,5,2);
      rect('#c52953',12,13,9,4);rect('#ec4260',13,16,7,3);rect('#b42046',15,19,3,2);
      rect(yellow,13,13,7);rect(cream,14,15,2,3);rect(cream,17,15,2,3);
      if(phase!==3)star(6+phase*2,10,phase===1?amber:yellow);
    }else if(id==='radar'){
      box(ink,1,1,22,22,6);box('#199999',3,3,18,18,5);box(mint,3,3,18,16,5);
      box(ink,5,5,14,14,4);box('#134258',6,6,12,12,3);
      rect('#23777e',6,11,12);rect('#23777e',11,6,1,12);
      rect(cream,7,3,5);rect(cream,4,6,2);
      for(let i=0;i<5;i++){
        const s=phase<2?1:-1,t=phase===0||phase===3?-1:1;
        rect(mint,11+s*i,11+t*i,2,2);
        if(i>1)rect('#27af8f',11+s*i,11+t*(i-1));
      }
      rect(cream,11,11,2,2);rect(pink,7,13,3,3);rect(cream,7,13);
      rect(yellow,16,7,2,2);rect(ink,10,21,4,2);
    }else if(id==='pulse'){
      for(const x of [1,11]){
        box(ink,x,3,12,12,3);box(purple,x+2,5,8,8,2);box(pink,x+2,5,8,6,2);
      }
      for(let i=0;i<11;i++){
        rect(ink,1+i,11+i,22-2*i);
        if(i<9)rect(purple,3+i,11+i,18-2*i);
        if(i<7)rect(pink,3+i,10+i,16-2*i);
      }
      rect('#ffabc5',5,5,4,2);rect(cream,4,7,2,2);
      rect(ink,3,11,18,3);rect(ink,7,7,4,6);rect(ink,10,12,5,5);rect(ink,14,9,4,4);
      rect(mint,3,12,5);rect(mint,8,9,2,4);rect(mint,10,11,1,4);
      rect(mint,11,14,2,2);rect(mint,13,12,2);rect(mint,15,10,2,3);rect(mint,17,12,4);
      rect(cream,4+phase*5,11,2,2);
    }else if(id==='duck'){
      // A toy duck with a real opening in the inflatable ring.
      box(ink,1,9,22,12,4);box(amber,3,10,18,9,3);box(yellow,3,10,18,7,3);
      box(ink,7,11,10,5,2);box('#3dbdda',9,12,6,2);
      rect(cream,7,16,7);rect('#f45a2d',4,14,2,3);rect('#f45a2d',17,14,2,3);
      box(ink,11,2,10,11,3);box(yellow,12,4,7,8,2);
      rect(ink,17,6,2,2);rect(cream,14,4,3);rect('#ff8169',14,8,2);
      box(ink,18,8,6,4);rect(amber,19,9,4,2);rect('#fffe93',13,10,3,2);
      rect(ink,2,7,3,4);rect(yellow,3,8,2,3);
      rect(aqua,4+phase,21,5);rect('#41aed4',12+phase%2,21,6);
      if(phase===1||phase===2)star(6,6,cream);
    }else if(id==='carton'){
      // The desk plant and the rolled drawing have already been packed.
      box(ink,3,7,18,15,2);rect('#974728',4,8,16,6);
      rect(ink,5,3,7,9);rect('#e5fbff',6,4,5,7);rect('#77caff',8,5,2,5);
      rect(cream,7,4,3);rect(ink,15,4,2,8);rect('#24984c',15,4,1,7);
      box(ink,11,3,6,5);box('#79f376',12,4,4,3);
      box(ink,16,1,6,6);box('#3edd7e',17,2,4,4);rect('#cfff88',19,2);
      rect('#ef9657',5,11,14,9);rect('#ffbe74',5,11,11,8);
      rect('#b46138',11,11,2,9);rect('#eb573f',6,15,4,3);rect(cream,7,16,2);
      rect(cream,14,14,4,4);rect('#784834',15,15,2);rect('#784834',15,17,2);
      for(let i=0;i<3;i++){
        rect(ink,3-i,10+i,10,2);rect(ink,11+i,10+i,10,2);
        rect('#ffd791',4-i,10+i,8);rect('#ffbd69',12+i,10+i,8);
      }
      if(phase===2)star(3,5,yellow);
    }else if(id==='lunch'){
      box(ink,5,5,18,17,2);box(amber,7,7,14,13);rect(yellow,7,8,14,10);
      box(ink,4,4,20,7,2);box(yellow,6,6,16,3);
      rect(cream,7,6,10);rect(ink,10,2,8,3);rect(amber,12,3,4,2);
      rect('#ed5a32',12,11,5,2);rect('#ed5a32',10,13,9,2);rect('#ed5a32',13,15,4,2);
      rect(cream,11,13,6);rect(cream,14,11,1,5);rect('#b64b2a',19,12,1,5);
      rect(aqua,phase%2,11,5);rect(cream,2-phase%2,14,4);rect(aqua,phase%2,17,4);
    }else if(id==='caps'){
      for(const [x,y,dark,light] of [[0,11,blue,'#728cff'],[2,3,'#6d349d','#bf87ff']]){
        box(ink,x+4,y+3,13,8);rect(dark,x+6,y+5,9,5);
        rect(light,x+6,y+7,2,2);
        for(let i=0;i<5;i++){
          const width=2+4*i;
          rect(ink,x+10-width/2,y+i-2,width,9-2*i);
        }
        for(let i=0;i<4;i++){
          const width=2+4*i;
          rect(light,x+10-width/2,y+i-1,width,7-2*i);
        }
        rect(cream,x+9,y,3);rect(yellow,x+9,y+2,9);rect(yellow,x+17,y+2,1,5);
        rect(amber,x+16,y+7,3,2);rect(yellow,x+17,y+6,1,2);
      }
      if(phase%2===0)star(3,6,yellow);
    }else if(id==='rocket'){
      box(ink,8,13,8,10,2);box('#ff572a',9,14,6,6+phase);
      rect(yellow,11,17,2,3+phase%2);
      box(ink,3,10,18,9,2);box(pink,4,11,16,6,2);
      box(ink,6,3,12,15,3);rect(ink,10,1,4,3);
      rect(pink,10,3,4,3);rect(pink,9,5,6,2);rect('#ed2664',8,6,8,2);
      rect(cream,8,8,8,7);rect('#b5bcf6',14,8,2,7);
      box(blue,9,8,6,6);box(aqua,10,9,4,4);rect(cream,10,9,2,2);
      rect(amber,8,15,8,1);rect(ink,11,17,2);
      if(phase%2)star(19,5,cream);else star(4,7,yellow);
    }else if(id==='ring'){
      box(ink,3,5,18,18,5);box(amber,5,7,14,14,4);box(yellow,5,7,14,12,4);
      box(ink,7,9,10,10,3);rect(purple,9,11,6,6);
      box(ink,5,0,14,10,3);box(aqua,7,2,10,6,2);rect(blue,10,6,5,2);
      rect(cream,8,3,4,2);star(19,3+phase%2,cream);
    }else if(id==='mute'){
      box(ink,1,2,22,18,4);box(cream,3,4,18,14,4);rect(ink,5,17,5,6);
      for(const x of [5,10,15])rect(blue,x,9,3,3);
      for(let i=0;i<17;i++){rect(ink,18-i,2+i,4,5);rect(pink,19-i,3+i,2,3);}
    }else if(id==='ruler'){
      rect(ink,0,7,24,7);rect(yellow,1,8,22,4);
      for(let i=3;i<23;i+=3)rect(ink,i,8,1,i%2?2:1);
      const x=12+[0,2,4,2][phase];
      for(const i of [2,x]){
        rect(ink,i,2,6,18);rect(aqua,i+1,3,4,16);
        rect(blue,i+1,12,4,4);rect(cream,i+1,6,3,3);
        rect(ink,i===2?i:i+3,18,3,4);
      }
    }else if(id==='lock'){
      box(ink,5,0,14,17,4);box(aqua,7,2,10,12,3);box(ink,9,4,6,9,2);
      box(ink,1,8,22,15,3);box(amber,3,10,18,11,2);box(yellow,3,10,18,9,2);
      box(ink,9,12,6,5);rect(ink,11,14,2,5);star(6,11+phase%2,cream);
    }else if(id==='shades'){
      rect(cream,1,7,22,4);rect(ink,0,8,24,3);
      for(const x of [1,13]){
        box(ink,x,8,10,9,2);rect('#080a19',x+1,10,8,4);
        for(let i=0;i<4;i++){
          rect('#bdf5ff',x+2+i,13-i,2);rect('#5979ce',x+5+i,13-i);
        }
        rect('#3d3167',x+3,15,5);
      }
      rect(ink,11,10,2,2);star(19,8,cream);
    }else if(id==='crown'){
      box(ink,3,11,18,10);rect(amber,5,12,14,7);rect(yellow,5,12,14,4);
      for(const [x,y] of [[2,6],[10,3],[18,6]]){
        box(ink,x-1,y-1,6,6);rect(ink,x,y+3,4,7);
        rect(yellow,x+1,y+2,2,8);rect(cream,x,y,4,2);
      }
      rect(yellow,5,13,14,3);rect(cream,6,17,12);rect('#bc3e27',6,14,2,2);
      rect('#bc3e27',16,14,2,2);box(purple,9,12,6,6);box(pink,10,13,4,4);rect(cream,11,13);
      star(3,5,cream);
    }else if(id==='bow'){
      for(let i=0;i<2;i++){
        c.save();if(i){c.translate(24,0);c.scale(-1,1);}
        box(ink,1,5,6,14);rect(ink,6,7,4,10);rect(ink,9,9,3,6);
        rect('#b52043',3,7,4,10);rect('#fb3355',3,7,2,9);rect(pink,5,9,4,6);
        rect('#991441',6,11,4,2);rect('#ffc4c2',3,7,2,2);c.restore();
      }
      box(ink,9,8,6,8);rect('#d52350',10,10,4,4);rect(cream,11,10,2);
    }else if(id==='halo'){
      rect('#397acc',4,7,16,3);rect('#397acc',4,15,16,3);
      for(const x of [0,19])box('#397acc',x,9,5,7,2);
      rect(aqua,5,8,14,2);rect(aqua,5,14,14,3);
      for(const x of [1,18]){
        rect(aqua,x,10,5,5);rect(cream,x+1,11,2,3);
      }
      rect(cream,5,14,14);rect(cream,6,8,12);star(17,7,cream);star(4,15,aqua);
    }else if(id==='pencil'){
      for(let i=0;i<14;i++)rect(ink,2+i,15-i,7,7);
      rect(ink,1,20,3,3);
      for(let i=0;i<14;i++){
        const col=i<3?'#f6cf91':i<9?yellow:i<11?aqua:pink;
        rect(col,3+i,16-i,5,5);
        rect(i<9?amber:purple,7+i,20-i);
        rect(cream,3+i,16-i);
      }
      rect(ink,3,19,2,2);star(6,6,yellow);
    }
    atlas.set(key,tile);
    return tile;
  }

  function draw(ctx,points,grid,time=0,open=0){
    if(grid<=0 || points.length<4 || (!selected.neck && !selected.back && !selected.tail))return;
    const head=points[0],phase=Math.floor(time/165)%4;
    const bite=Math.min(1,Math.max(0,open));
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    function pin(id,index,size,offset){
      if(!id||!available(id))return;
      const i=Math.floor(index),p=points[i],q=points[i+1]||p;
      const x=p.x+(q.x-p.x)*(index-i),y=p.y+(q.y-p.y)*(index-i);
      // Shrink away from the face on a hairpin, including at a newly grown tail.
      const room=Math.hypot(x-head.x,y-head.y)-grid*(.64+.06*bite);
      const w=Math.min(grid*size*(1+.105*bite),room*2.1);
      if(w<grid*.34)return;
      const bob=time?grid*.025*Math.sin(time/195+offset):0;
      ctx.drawImage(image(id,(phase+offset+(bite>.5?1:0))%4),x-w/2,y-w/2+bob-grid*.045*bite,w,w);
    }
    pin(selected.tail,points.length-1,.95,0);
    pin(selected.back,Math.min(2.6,points.length-2),1,1);
    pin(selected.neck,1.19,.74,2);
    ctx.restore();
  }

  function head(ctx,x,y,size,graduated,open,skin){
    const id=selected.head;
    if(!id || !available(id))return;
    const high=graduated || skin==='chick';
    const [dx,dy,scale]=id==='veil'?[-.36,high?-.36:-.31,.72]:id==='shades'?[0,.103,.85]:id==='pencil'?[.4,-.204,.61]:
      id==='halo'?[0,high?-.81:-.61,.9]:[0,high?-.67:-.48,high?.48:.68];
    const w=size*scale;
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(image(id),x+dx*size-w/2,Math.max(w*.27,y+dy*size)-w/2,w,w);
    ctx.restore();
  }
  function chosen(){
    return Object.fromEntries(Object.entries(selected).filter(([,id])=>available(id)));
  }
  function secret(){
    const {neck,back,tail,head}=chosen();
    if(back==='mute'&&tail==='lock')return ['小班家教证','今日教案《保护隐私》。系统已拦截附件《小班通讯录》。'];
    if(neck==='ring'&&tail==='rocket')return ['榜一见习家属','她说老公晚安。他下线以后，她又结了六次婚。'];
    if(back==='lunch'&&tail==='caps')return ['名校常驻','清华大学唯一对他提出过学术要求的教授，要求不要放香菜。'];
    if(back==='carton'&&tail==='ruler')return ['弹性考勤','别人迟到算旷工，自己离职算远程办公。'];
    if(neck==='pulse'&&tail==='lock')return ['仅限探视','镜头已关闭。今天把手机收好，握一会儿她的手。'];
    if(head==='shades'&&tail==='caps')return ['学历滤镜','请上传代表作品。您已连续三次上传毕业证。'];
    if(back==='carton'&&tail==='rocket')return ['连续创业者','上一个项目亏损的原因，现已担任本项目 CEO。'];
    if(neck==='blackcard'&&tail==='lock')return ['家族办公室','一人创业，三代风控。'];
    if(back==='fund'&&tail==='ruler')return ['建筑学世家','父亲负责出资，儿子负责创造沉没成本。'];
    if(head==='pencil'&&back==='mute')return ['独立研究员','经同行评议，同行表示不认识他。'];
    if(head==='veil'&&tail==='caps')return ['国际化人才','简历上每多一个英文地名，面试官就少问一个技术问题。'];
    return null;
  }
  window.Trinkets={items,lines,secret,draw,head,image,today,toggle,clear,chosen,available};
})();
