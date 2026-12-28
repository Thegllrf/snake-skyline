(() => {
  'use strict';
  // Fixed QR matrix for https://thegllrf.github.io/snake-skyline/ (version 3, ECC M).
  // Exporting a print needs neither a third-party image nor a public image upload.
  const qr = [
    "11111110001001110011001111111",
    "10000010000000110000101000001",
    "10111010000110001110101011101",
    "10111010010110101001101011101",
    "10111010001010111110001011101",
    "10000010110111111111101000001",
    "11111110101010101010101111111",
    "00000000000100101100000000000",
    "10010110100101111001010100000",
    "11001001101110001000111001001",
    "10001011101100001011111101110",
    "10110100100101100011010100110",
    "01100011101101000100011001011",
    "00111101000010000001110000000",
    "01011110010000100000110011111",
    "10010001001101111111010001010",
    "11101010101000110110110000010",
    "01110000110010100100001101001",
    "10001010001001000100001010011",
    "00001101000000110111110110011",
    "10011011011010001000111110100",
    "00000000111110001111100010111",
    "11111110010100001110101010010",
    "10000010110010100010100011100",
    "10111010011110011100111110000",
    "10111010110001000000101111110",
    "10111010011100100001100011101",
    "10000010000000110101100100010",
    "11111110101001100101101110010",
  ];
  const ink='#121c34', blue='#143fef', red='#ef432c', paper='#faf7ec';
  const sans='"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';
  const mono='Menlo,"Courier New",monospace';
  const pad=n=>String(n).padStart(2,'0');

  // The emperor's print deliberately carries no player name, rank or drawing.
  // The shield is the academy's own pixel snake in collegiate colours.
  function makeEmperorPrint(degree){
    const sheet=document.createElement('canvas');
    sheet.width=1080;sheet.height=1350;
    const c=sheet.getContext('2d');
    const navy='#162953',gold='#ad8036';
    c.fillStyle='#fffefa';c.fillRect(0,0,sheet.width,sheet.height);
    c.save();c.translate(540,90);
    const shield=new Path2D('M-72 0H72V68Q72 124 0 152Q-72 124 -72 68Z');
    c.fillStyle=navy;c.fill(shield);c.lineWidth=4;c.strokeStyle=gold;c.stroke(shield);
    c.save();c.translate(0,9);c.scale(.88,.87);c.lineWidth=2;c.strokeStyle='#f2d99e';c.stroke(shield);c.restore();
    c.fillStyle='#fffefa';
    c.fill(new Path2D('M-42 31H35V39H44V64H-14V77H42V98H33V107H-23V98H-36V88H18V85H-42Z'));
    c.fillStyle=navy;c.fillRect(23,42,9,10);
    c.fillStyle='#ffd376';c.fillRect(32,64,6,8);
    c.fill(new Path2D('M0 116L5 122L0 128L-5 122Z'));
    c.restore();
    c.textAlign='center';c.fillStyle=navy;
    c.font='900 65px '+sans;c.fillText('蛇 蛇 建 筑 学 院',540,328,855);
    c.font='bold 25px Georgia,serif';c.fillText('S N A K E   S K Y L I N E    ·    S C H O O L   O F   A R C H I T E C T U R E',540,376,800);
    c.fillStyle=gold;c.fillRect(357,415,160,2);c.fillRect(563,415,160,2);
    c.fill(new Path2D('M540 407L549 416L540 425L531 416Z'));
    c.fillStyle=navy;c.font='700 43px '+sans;
    c.fillText(degree,540,500);
    return sheet.toDataURL('image/png');
  }

  function makeSheet(game, date) {
    const {edges,first,last,steps}=game.drawing();
    const topic=game.daily||game.practice;
    const score=game.score+(topic?game.designBonus(topic.metric):0);
    const base=document.createElement('canvas');
    base.width=1080; base.height=1350;
    const c=base.getContext('2d');
    function rect(x,y,w,h,color) {
      c.fillStyle=color;
      c.fillRect(x,y,w,h);
    }
    function label(str,x,y,size,color=ink,max=980,family=sans,weight=800,align='left') {
      c.fillStyle=color;
      c.font=weight+' '+size+'px '+family;
      c.textAlign=align;
      c.fillText(str,x,y,max);
    }
    function dot(x,y,r,color) {
      c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
    }
    rect(0,0,1080,1350,paper);
    // The drafting grid, attribution and skyline never change while typing.
    rect(54,49,34,34,blue);
    rect(61,56,20,5,paper);rect(61,56,5,12,paper);
    rect(61,65,20,4,paper);rect(76,65,5,12,paper);rect(61,73,20,4,paper);
    label('SNAKE SKYLINE',104,78,33,blue,415,mono);
    const stamp=game.daily?game.daily.day.replaceAll('-','.'):[date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('.');
    label(stamp,1026,78,32,ink,340,mono,700,'right');
    rect(54,104,972,4,ink);
    label('一条蛇的作品集',47,228,110,ink,792,sans,950);
    const mark=game.seal?'#ae740c':red;
    c.save();c.translate(935,212);c.rotate(-.135);c.strokeStyle=mark;
    if(game.seal)rect(-78,-76,156,152,'#fff1b9');
    c.lineWidth=6;c.strokeRect(-78,-76,156,152);
    c.lineWidth=2;c.strokeRect(-69,-67,138,134);
    label(game.seal?'金桂':game.score>=10?'准予':'继续',0,-6,54,mark,122,sans,900,'center');
    label(game.seal?'获奖':game.score>=10?'毕业':'深造',0,52,54,mark,122,sans,900,'center');
    c.restore();
    label('设计师',55,309,36,blue,145);
    rect(184,275,3,40,blue);

    const top=357, floor=925;
    c.save();
    c.beginPath();c.rect(0,top,1080,floor-top);c.clip();
    for(let x=0;x<1080;x+=30)rect(x,top,1,floor-top,x%150?'#e3e4de':'#d3d9db');
    for(let y=top;y<floor;y+=30)rect(0,y,1080,1,(y-top)%150?'#e3e4de':'#d3d9db');
    rect(0,top,1080,2,'#a7afba');
    dot(134,534,92,red);
    for(let y=556;y<631;y+=10)rect(0,y,230,Math.max(1,(y-546)/13),paper);
    // Recessed buildings and stepped foreground silhouettes leave a site
    // between the two towers. Coordinates are independent of the gameplay.
    function tower(x,w,y,tone,lit,style=0) {
      rect(x,y,w,floor-y,tone);
      if(style===0){
        for(let i=x+7;i<x+w-6;i+=11)rect(i,y+12,3,floor-y-12,lit);
      } else if(style===1) {
        for(let h=y+10;h<floor;h+=14)for(let i=x+6;i<x+w-6;i+=10)
          if((h*3+i*11)%17<10)rect(i,h,4,6,lit);
      } else {
        for(let h=y+9;h<floor;h+=12)rect(x+6,h,w-12,3,lit);
      }
    }
    for (let i=0;i<31;i++){
      const x=i*36-4;
      const y=(x>265&&x<784?835:660)+Math.sin(i*31.2)*33+Math.cos(i*21.7)*59;
      tower(x,34,y,'#c5ccd3','#e0e3df',i%3);
      if(i%3===0)rect(x+17,y-27,2,27,'#aab3c2');
    }
    const haze='#66768b',glass='#a0acb8',light='#566682';
    for(const [x,w,y] of [[-8,56,614],[70,51,711],[175,79,590],[248,55,745],
          [777,52,722],[890,56,654],[982,48,574],[1028,64,702]])tower(x,w,y,haze,glass,2);
    // Art Deco spire
    rect(127,477,5,95,ink);rect(122,525,15,54,ink);
    for(let i=0;i<5;i++)rect(117-i*6,550+i*23,25+i*12,150,ink);
    tower(87,85,650,ink,light,0);
    rect(127,514,4,162,ink);
    tower(53,47,729,ink,light,1);
    tower(-6,51,673,ink,light,2);
    tower(182,51,767,ink,light,2);
    tower(245,39,696,ink,light,0);
    // Offset setbacks, antenna and a narrow neighbouring tower
    rect(873,407,4,119,ink);rect(870,482,10,42,ink);
    rect(858,511,34,42,ink);rect(846,535,58,44,ink);
    tower(833,84,565,ink,light,0);
    tower(804,35,692,ink,light,1);
    tower(924,49,747,ink,light,2);
    tower(978,50,631,ink,light,1);
    rect(984,615,38,16,ink);rect(993,586,3,29,ink);
    tower(1034,52,697,ink,light,0);
    for(let i=0;i<27;i++){
      const y=858+Math.cos(67*i)*26;
      if (i>6&&i<20)continue;
      rect(i*41,y,42,100,ink);
      if(i%2===0)rect(i*41+19,y-12,15,12,ink);
    }
    rect(0,floor-17,1080,17,ink);
    const site={x:308,y:399,w:464,h:509};
    rect(site.x,site.y,site.w,site.h,'#fcfaefc9');
    c.lineWidth=4;c.strokeStyle=red;c.strokeRect(site.x,site.y,site.w,site.h);
    for(const x of [site.x,site.x+site.w])for(const y of [site.y,site.y+site.h]) {
      rect(x-12,y-1.5,24,3,red);rect(x-1.5,y-12,3,24,red);
    }
    // Both the live result and public gallery paint the same unordered linework.
    let xmin=first.x,xmax=first.x,ymin=first.y,ymax=first.y;
    for(const [a,b,x,y] of edges){
      xmin=Math.min(xmin,a,x);xmax=Math.max(xmax,a,x);
      ymin=Math.min(ymin,b,y);ymax=Math.max(ymax,b,y);
    }
    const dx=xmax-xmin,dy=ymax-ymin;
    const sx=(site.w-62)/Math.max(dx,1),sy=(site.h-62)/Math.max(dy,1);
    const px=p=>site.x+site.w/2+(p.x-(xmin+xmax)/2)*sx;
    const py=p=>site.y+site.h/2+(p.y-(ymin+ymax)/2)*sy;
    const path=new Path2D();
    for (const [a,b,x,y] of edges){
      path.moveTo(px({x:a}),py({y:b}));path.lineTo(px({x}),py({y}));
    }
    c.lineCap='square';
    c.lineWidth=Math.min(14,Math.min(sx,sy)*.53);
    c.strokeStyle=blue;c.lineJoin='miter';c.stroke(path);
    dot(px(first),py(first),15,blue);dot(px(first),py(first),7,paper);
    dot(px(last),py(last),17,paper);dot(px(last),py(last),13,red);
    c.restore();
    // A small drawing legend doubles as the caption for short, straight runs.
    rect(0,floor,1080,4,ink);
    dot(69,974,11,blue);dot(69,974,5,paper);
    label('起点',91,985,28);
    rect(185,971,56,7,blue);label('本局轨迹',256,985,28);
    dot(420,974,10,red);label('终点',443,985,28);
    label(steps+' STEPS',1027,986,31,ink,380,mono,700,'right');
    rect(54,1014,972,4,ink);
    label(game.daily?'竞赛得分':game.practice?'练习得分':'本局得分',54,1082,33);
    label(pad(score),49,1194,111,blue,241,mono,900);
    rect(313,1056,2,144,'#bcc1c1');
    rect(54,1238,731,2,ink);
    const quip=!dx?'老师，这是一部直达电梯。':!dy?'老师，这是一座天桥。':
      !score?'尚未开工，就碰到了规划红线。':
      score>=10?'毕业了。那栋楼还在等验收。':
      score%2?'这一处退台，是为了够到那个包。':'老师，我刚跟旁边的楼交流过了。';
    const caption=topic?(game.daily?'每日赛 · ':'自由选题 · ')+topic.title:game.bonusCount>0?'偷刷医药费 '+game.bonusCount+' 次 · +'+game.bonusCount*5+' 分':quip;
    if(topic&&game.bccHits){
      label(caption,54,1282,34,ink,735);
      label('被 BCC 抓到 '+game.bccHits+' 次 · 断尾 '+game.bccLost+' 节',54,1322,30,red,735);
    }else label(caption,54,1301,39,ink,735);
    rect(815,1041,222,222,'#fff');
    const unit=Math.floor(222/(qr.length+8)),offset=Math.floor(qr.length*unit/2);
    qr.forEach((row,y)=>[...row].forEach((bit,x)=>{
      if(bit==='1')rect(926-offset+x*unit,1152-offset+y*unit,unit,unit,ink);
    }));
    label('蛇蛇建筑学院',926,1300,30,blue,230,sans,900,'center');

    const out=document.createElement('canvas');
    out.width=base.width;out.height=base.height;
    const paint=out.getContext('2d');
    return (name,mine)=>{
      paint.drawImage(base,0,0);
      const ranked=mine && mine.name===name;
      const board=game.practice?'设计加分':game.daily?(mine?.historical?'交图时排名':'每日赛排名'):mine?.personal?'个人最高排名':'全球排名';
      const note=ranked && mine.score!==score?board+' · 最高 '+mine.score+' 分':board;
      paint.fillStyle=ink;paint.font='800 45px '+sans;
      const credit=game.credit;
      paint.fillText(name||'匿名同学',211,312,credit?470:605);
      if(credit){
        paint.textAlign='right';paint.fillStyle='#764415';paint.font='800 30px '+sans;
        paint.fillText('「'+credit+'」',1022,311,310);paint.textAlign='left';
      }
      paint.font='800 33px '+sans;paint.fillText(note,361,1082,425);
      paint.fillStyle=ranked?blue:'#657084';
      paint.font=ranked?'900 111px '+mono:'800 72px '+sans;
      paint.fillText(game.practice?'+'+game.designBonus(topic.metric):ranked?'#'+mine.rank:'未上榜',355,1194,432);
      return out.toDataURL('image/png');
    };
  }

  // Keep the original PNG in a real image, so system long-press menus work.
  // A second modal can sit above the gallery without replacing its contents.
  function showOriginal(image,touch) {
    const layer=document.createElement('dialog');
    layer.className='sharePreview';
    layer.setAttribute('aria-label','作品原图');
    layer.style.cssText='position:fixed;inset:0;margin:0;padding:12px;display:grid;place-items:center;z-index:1000;'+
      'width:100%;height:100%;height:100dvh;max-width:none;max-height:none;border:0;background:#090d2ccc;overscroll-behavior:contain';
    layer.innerHTML='<section style="max-width:100%;overflow:hidden;background:#fff6dc;color:#121432;border:3px solid #121432;border-radius:12px;box-shadow:0 5px #121432">'+
      '<div class="galleryBar"><h2>作品原图</h2><button type="button" aria-label="关闭原图">关闭</button></div>'+
      '<img style="display:block;margin:12px auto;width:auto;height:auto;max-width:calc(100vw - 54px);max-height:calc(100vh - 165px);max-height:calc(100dvh - 165px);-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto">'+
      '<div style="font-size:14px;text-align:center;padding:0 12px 12px">'+
      (touch?'长按图片，发给朋友或保存到相册。':'右键复制或另存图片，再发给朋友。')+'</div></section>';
    const original=layer.querySelector('img'),button=layer.querySelector('button');
    original.src=image.src;original.alt=image.alt;
    function close(){
      if(layer.open && layer.close)layer.close();
      layer.remove();
    }
    button.onclick=close;
    layer.onclick=e=>{if(e.target===layer)close();};
    layer.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape'){e.preventDefault();close();}
    };
    layer.onclose=()=>layer.remove();
    image.parentNode.append(layer);
    try {layer.showModal();}
    catch {layer.setAttribute('open','');button.focus({preventScroll:true});}
    return original;
  }

  function attach(game,date,root=document) {
    // Create the regular canvas only if it will be displayed. Both editions
    // use the same share, download, long-press and clipboard paths.
    const toggle=root===document&&game.emperor&&root.querySelector('#toggleEdition');
    const degree=()=>game.score>=10?'建筑学硕士':'建筑学硕士（在读）';
    let blank=!!toggle,cover,render;
    const image=root.querySelector('#sheet,.galleryImage'), share=root.querySelector('#sharePrint,.galleryShare');
    const download=root.querySelector('#savePrint,.gallerySave'), info=root.querySelector('#shareInfo,.galleryInfo');
    const ua=navigator.userAgent;
    const embedded=/MicroMessenger|WeChat|Weibo|QQ\/|\bwv\b/i.test(ua);
    const ios=/iP(hone|ad|od)/i.test(ua) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
    const touch=embedded || ios || /Android|Mobile/i.test(ua) || matchMedia('(pointer:coarse)').matches;
    const filename=()=>blank?'snake-skyline-emperor.png':'snake-skyline-'+game.score+'.png';
    let pending,timer,name,rank,score,url,file,original,sharing=false,lastOwner,printedScore;
    if(toggle){
      toggle.parentElement.hidden=false;
      toggle.onclick=()=>{
        const saved=pending||{author:name,owner:lastOwner};
        blank=!blank;
        try{
          pending=saved;
          flush(true);
        }catch{
          blank=!blank;
          info.textContent='切换失败，仍可保存当前图片。';
          return;
        }
        toggle.textContent=blank?'看原作':'看学历';
        root.querySelector('#editionName').textContent=blank?'皇帝的作品集':'原版作品集';
        root.querySelector('#editionInfo').textContent=blank?'仅同等学历可见':'署名和轨迹可见';
      };
    }
    if(root===document)window.onacademytitlechange=()=>{
      if(!image.isConnected)return;
      game.credit=Academy.title();
      const saved=pending||{author:name,owner:lastOwner};name=null;update(saved.author,saved.owner);flush();
    };
    function flush(force=false) {
      clearTimeout(timer);
      if(!pending)return;
      const {author,owner}=pending;
      pending=null;
      if(printedScore!==game.score){printedScore=game.score;render=cover=url=null;}
      if(!force && name===author && rank===owner?.rank && score===owner?.score && owner?.personal===lastOwner?.personal &&
        owner?.historical===lastOwner?.historical && url)return;
      lastOwner=owner;name=author;rank=owner?.rank;score=owner?.score;
      if(!force&&blank&&url)return;
      if(blank)url=cover??=makeEmperorPrint(degree());
      else{
        render??=makeSheet(game,date);
        url=render(name,owner);
      }
      file=null;
      image.src=url;
      image.alt=blank?'皇帝的作品集，只有蛇蛇建筑学院校徽和'+degree()+'字样':(name||'匿名同学')+'的天际线作品集，本局 '+game.score+' 分，'+
        (owner?(game.daily?'每日赛排名第 ':'全球排名第 ')+rank+' 名，最高 '+score+' 分':'未上榜')+(game.bonusCount?'，偷刷医药费 '+game.bonusCount+' 次':'');
      if(original?.isConnected){original.src=url;original.alt=image.alt;}
      info.textContent='';
    }
    function update(author,mine) {
      const owner=mine && author===mine.name?mine:null;
      pending={author,owner};
      clearTimeout(timer);
      // Paint the initial result and rank confirmations immediately. Coalesce typing.
      if(!url || owner || author===name)flush();
      else timer=setTimeout(()=>{if(image.isConnected)flush();},150);
    }
    function asFile() {
      if(!file){
        const bin=atob(url.slice(url.indexOf(',')+1));
        const bytes=new Uint8Array(bin.length);
        for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
        file=new File([bytes],filename(),{type:'image/png'});
      }
      return file;
    }
    function preview() {
      if(!image.isConnected || original?.isConnected)return;
      flush();
      original=showOriginal(image,touch);
    }
    download.onclick=()=>{
      flush();
      const a=document.createElement('a');
      if(embedded || ios || !('download' in a))return preview();
      a.href=url;a.download=filename();
      image.parentNode.append(a);
      try {a.click();}
      catch {return preview();}
      finally {a.remove();}
      const link=document.createElement('button');
      link.type='button';link.textContent='打开原图';link.onclick=preview;
      link.style.cssText='font:inherit;color:inherit;box-shadow:none;border:0;height:auto;background:none;padding:0;text-decoration:underline';
      info.replaceChildren('若未下载，请',link,'。');
    };
    share.onclick=async()=>{
      if(sharing)return;
      flush();
      info.textContent='';
      if(embedded)return preview();
      sharing=true;
      try {
        // Keep the user gesture alive: no fetch or async canvas conversion before share.
        if(navigator.share){
          const files=[asFile()];
          if(!navigator.canShare || navigator.canShare({files})){
            await navigator.share({files});
            return;
          }
        }
        if(!touch && navigator.clipboard?.write && window.ClipboardItem){
          await navigator.clipboard.write([new ClipboardItem({'image/png':asFile()})]);
          info.textContent='作品图已复制，粘贴到聊天框就能分享。';
          return;
        }
        preview();
      } catch(e) {
        if(e.name!=='AbortError')preview();
      } finally {sharing=false;}
    };
    return update;
  }
  // A native dialog keeps the leaderboard at the same scroll position on return.
  async function viewPortfolio(player,base='') {
    if (document.querySelector('.galleryDialog')) return;
    const dialog=document.createElement('dialog');
    dialog.className='galleryDialog';
    dialog.setAttribute('aria-labelledby','galleryTitle');
    dialog.innerHTML='<div class="galleryBar"><h2 id="galleryTitle">最高分作品集</h2><button class="galleryClose" aria-label="关闭作品集">×</button></div>'+
      '<div class="galleryPaper"><p role="status" class="galleryStatus"></p><img class="galleryImage" alt="" hidden></div>'+
      '<div class="galleryButtons" hidden><button class="galleryShare">一键分享</button><button class="gallerySave">保存图片</button></div>'+
      '<div role="status" class="galleryInfo"></div>';
    const status=dialog.querySelector('.galleryStatus');
    status.textContent='正在取图…';
    const abort=new AbortController();
    dialog.addEventListener('close',()=>{abort.abort();dialog.remove();},{once:true});
    dialog.querySelector('.galleryClose').onclick=()=>dialog.close();
    dialog.onclick=e=>{
      const box=dialog.getBoundingClientRect();
      if (e.target===dialog && (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)) dialog.close();
    };
    document.body.append(dialog);
    dialog.showModal();
    if(!player.work){
      status.textContent=player.name+' 的 '+player.score+' 分纪录还没有作品图。追平或刷新纪录时，可以在结算页补交。';
      return;
    }
    const timer=setTimeout(()=>abort.abort(),9000);
    try {
      const response=await fetch(base+'/api/scores?work='+encodeURIComponent(player.work),{
        signal:abort.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'
      });
      if (response.status===404) {
        status.textContent='这条纪录已更新或撤下，请刷新排行榜。';
        return;
      }
      if (!response.ok) throw Error();
      const item=await response.json();
      if(!dialog.open)return;
      const [year,month,day]=item.date.split('-').map(Number);
      const render=attach({score:item.score,bonusCount:item.bonusCount,drawing:()=>item.drawing},new Date(year,month-1,day),dialog);
      render(item.name,item);
      status.hidden=true;
      dialog.querySelector('.galleryImage').hidden=false;
      dialog.querySelector('.galleryButtons').hidden=false;
    } catch {
      status.textContent='暂时取不到作品图，请稍后再试。';
    } finally {clearTimeout(timer);}
  }
  if (typeof window!=='undefined') {
    window.attachPortfolio=attach;
    window.viewPortfolio=viewPortfolio;
  }
})();
