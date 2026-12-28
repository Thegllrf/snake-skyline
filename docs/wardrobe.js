(() => {
  'use strict';
  const names = {classic:'条纹衫',mecha:'机甲',chick:'小鸡',ceo:'霸总',laureate:'金桂冠'};
  const accents={classic:'#9af58a',mecha:'#60ecff',chick:'#ffde57',ceo:'#ffb169',laureate:'#ffd86a'};
  const ink='#11122b';
  function fill(ctx,d,color,line=ink,w=8) {
    const path=new Path2D(d);
    ctx.fillStyle=color;ctx.fill(path);
    if (line) {ctx.strokeStyle=line;ctx.lineWidth=w;ctx.stroke(path);}
  }
  function head(ctx,x,y,size,face,graduated,open,skin) {
    Art.head(ctx,x,y,size,face,graduated,open,skin,accessories);
    window.Trinkets?.head(ctx,x,y,size,graduated,open,skin);
  }
  function accessories(ctx,x,y,size,graduated,skin) {
    if(skin==='classic')return;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(size/278,size/278);
    ctx.lineJoin='round';
    if (skin==='mecha'){
      for(const side of [-1,1]){
        ctx.save();ctx.scale(side,1);
        fill(ctx,'M91 -15 H132 L144 3 V57 L119 77 H95 Z','#5674dc');
        fill(ctx,'M112 5 H129 V49 L116 58 Z','#6ffcff',null);
        ctx.restore();
      }
      fill(ctx,'M-108 1 L-14 9 L86 7 L111 19 L98 54 L38 62 L14 46 L-6 46 L-28 58 L-96 48Z','#12306ee6');
      fill(ctx,'M-100 11 L-10 19 L85 17 L102 22 L95 34 L11 30 L-88 27 Z','#5ffff7',null);
      fill(ctx,'M-46 13 L-19 17 L-32 37 L-58 34Z','#bcffff',null);
    }else if (skin==='laureate'){
      // The wreath sits lower on graduation day, just below the mortarboard.
      if(graduated){ctx.translate(0,6);ctx.scale(1,.76);}
      for(const sign of [-1,1]){
        ctx.save();
        ctx.scale(sign,1);
        fill(ctx,'M-4 -63Q100 -55 136 -146Q115 -58 0 -49Z','#e5972b','#642a1b',5);
        for(const [x,y,angle] of [[8,-58,-.67],[42,-62,-1.13],[76,-76,-1.34],[105,-97,-1.55],[128,-131,-1.4],
          [20,-56,.32],[58,-65,.07],[92,-85,-.1],[118,-115,-.42]]){
          ctx.save();ctx.translate(x,y);ctx.rotate(angle);
          fill(ctx,'M0 0Q14 -28 49 -9Q32 16 0 0Z','#ffcf35','#6e3619',5);
          fill(ctx,'M2 -1Q16 -25 45 -9Z','#fff99d',null);
          fill(ctx,'M5 1L37 -6Q23 8 5 1Z','#e98a20',null);
          ctx.restore();
        }
        ctx.restore();
      }
      fill(ctx,'M-24 -60L0 -82L24 -60L0 -36Z','#ffcf37','#6b2d27',5);
      fill(ctx,'M-13 -60L0 -72L13 -60L0 -46Z','#ec3347',null);
      fill(ctx,'M-10 -60L0 -69L5 -63L-6 -57Z','#ffd3af',null);
      fill(ctx,'M150 -144L156 -127L174 -120L156 -114L150 -96L143 -114L126 -120L143 -127Z','#fffdec','#ffcc35',3);
    }else if (skin==='ceo'){
      ctx.rotate(.045);
      fill(ctx,'M-103 13 L-86 3 L-12 8 L4 17 L20 10 L96 6 L109 14 L101 28 L92 58 Q66 83 27 59 L12 33 L-2 33 L-18 57 Q-53 81 -83 61 L-96 30Z','#0c1022','#efbd59',7);
      for(const dx of [-80,35]){
        ctx.save();ctx.translate(dx,17);
        fill(ctx,'M0 1 H41 L9 34 H-2 Z','#4c5275',null);
        fill(ctx,'M14 1 H24 L-2 27 V17 Z','#c6d2eb',null);
        ctx.restore();
      }
    }else if(skin==='chick'){
      if(!graduated){
        fill(ctx,'M-80 -135 C-141 -208 -67 -224 -49 -180 C-49 -253 20 -244 9 -183 C58 -243 97 -176 49 -144 Z','#ff484b','#641c2b',10);
        fill(ctx,'M-105 -76 Q-110 -169 -19 -167 Q86 -187 112 -66 Q68 -106 -4 -90 Q-64 -104 -105 -76Z','#ffda34','#ff9416',9);
        fill(ctx,'M-29 -131 Q-3 -163 26 -127 L0 -108Z','#ff7638','#963c0a',4);
        for(const dx of [-51,46]){
          ctx.fillStyle=ink;ctx.beginPath();ctx.arc(dx,-134,10,0,Math.PI*2);ctx.fill();
        }
      }
      for(const side of [-1,1]){
        ctx.save();ctx.scale(side,1);
        fill(ctx,'M89 79 Q110 69 112 88 Q107 107 81 101 Q69 84 89 79Z','#ff8572',null);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function bench(list,refresh){
    const kit=window.Trinkets;
    if(!kit)return null;
    const nav=document.createElement('nav');
    nav.id='closetTabs';
    nav.setAttribute('aria-label','换装分类');
    nav.innerHTML='<button id="suitsTab" aria-pressed="true">服装</button>'+
      '<button id="trinketsTab" aria-pressed="false">小配饰</button>'+
      '<button id="openBags"><i></i>开档案袋 × '+(window.Bags?.count()||0)+'</button>';
    const rack=document.createElement('section');
    rack.id='trinketBench';rack.hidden=true;
    rack.innerHTML='<div class="kitPreview"><canvas width="792" height="226" aria-label="试穿预览"></canvas>'+
      '<div class="kitTip"><span id="kitTheme"></span><button id="kitClear">全部摘下</button></div></div>'+
      '<div id="kitNote" role="status"></div>'+
      '<button id="kitEmperor" data-trinket="emperor"><canvas width="24" height="24"></canvas>'+
      '<span><b></b><small></small></span><strong></strong></button>'+
      '<div class="kitRows"></div>';
    list.before(nav);list.after(rack);
    const $=id=>document.getElementById(id),slots={neck:'颈饰',back:'背饰',tail:'尾饰',head:'头饰'};
    const theme=kit.today();
    $('kitTheme').textContent='今日 · '+theme.title;
    const controls=[];
    const emperor=$('kitEmperor');
    emperor.querySelector('canvas').getContext('2d').drawImage(kit.image('emperor'),0,0);
    emperor.onclick=()=>{
      kit.toggle('emperor');
      update(kit.chosen().back==='emperor'?kit.lines.emperor:'已摘下皇帝的作品集');
      refresh(kit.chosen().back==='emperor');
    };
    function update(note){
      const worn=kit.chosen();
      for(const [button,item] of controls){
        button.setAttribute('aria-pressed',String(worn[item.slot]===item.id));
      }
      $('kitClear').disabled=!Object.keys(worn).length;
      const unlocked=kit.available('emperor'),active=worn.back==='emperor';
      const progress=Number(worn.neck==='ring')+Number(worn.tail==='caps');
      emperor.disabled=!unlocked;
      emperor.setAttribute('aria-pressed',String(active));
      emperor.querySelector('b').textContent=unlocked?'皇帝的作品集':'隐藏背饰 · 不用开袋';
      emperor.querySelector('small').textContent=unlocked?
        (active?'作品集特效已开启':'永久解锁 · 背饰'):'同时戴上叠叠学位帽和单向婚戒';
      emperor.querySelector('strong').textContent=unlocked?(active?'摘下':'装备'):progress+' / 2';
      const combo=note===kit.lines.emperor?null:kit.secret();
      const tip=$('kitNote');
      tip.classList.toggle('kitSecret',!!combo);
      tip.textContent=combo?'':note||(active?kit.lines.emperor:'每个部位戴一件，凑对还能解锁隐藏评语。');
      if(combo){
        const label=document.createElement('b');label.textContent='✦ '+combo[0];
        tip.append(label,document.createTextNode(combo[1]));
      }
    }
    for(const [slot,label] of [...Object.entries(slots),['rare','典藏']]){
      const row=document.createElement('div');
      row.className=slot==='rare'?'kitRow kitRare':'kitRow';
      const title=document.createElement('b');
      title.textContent=label;row.append(title);
      for(const item of kit.items.filter(i=>slot==='rare'?i.rarity:!i.rarity&&i.slot===slot&&i.id!=='emperor')){
        const button=document.createElement('button');
        button.dataset.trinket=item.id;
        button.title=kit.lines[item.id];
        const icon=document.createElement('canvas');
        icon.width=icon.height=24;
        icon.getContext('2d').drawImage(kit.image(item.id),0,0);
        const text=document.createElement('span');
        text.textContent=item.name;
        if(item.rarity){
          const rarity=document.createElement('i');
          rarity.textContent=item.rarity+' · '+slots[item.slot][0];
          button.dataset.grade=item.rarity;
          button.append(rarity);
        }
        button.append(icon,text);
        if(item===theme.item)button.classList.add('todayKit');
        if(!kit.available(item.id)){
          button.disabled=true;
          button.title='开档案袋解锁';
          button.setAttribute('aria-label',item.name+'，'+slots[item.slot]+'，开档案袋解锁');
        }
        button.onclick=()=>{
          const locked=!kit.available('emperor');
          kit.toggle(item.id);
          const on=kit.chosen()[item.slot]===item.id;
          const found=locked&&kit.available('emperor');
          update(found?'隐藏背饰「皇帝的作品集」已永久解锁！':on?kit.lines[item.id]:'已摘下'+item.name+' · 自动保存');
          refresh(on);
        };
        row.append(button);controls.push([button,item]);
      }
      rack.querySelector('.kitRows').append(row);
    }
    function tab(showKit){
      list.hidden=showKit;rack.hidden=!showKit;
      $('suitsTab').setAttribute('aria-pressed',String(!showKit));
      $('trinketsTab').setAttribute('aria-pressed',String(showKit));
      $('panel').scrollTop=0;
      refresh(false);
    }
    $('suitsTab').onclick=()=>tab(false);
    $('trinketsTab').onclick=()=>tab(true);
    $('kitClear').onclick=()=>{kit.clear();update('配饰已全部摘下');refresh(false);};
    $('openBags').hidden=!window.Bags;
    $('openBags').onclick=()=>window.Bags.open();
    update();
    return rack.querySelector('canvas');
  }

  // The selector uses the same artwork, including the player's head, as the board.
  function menu(current,face,choose,reduce,unlocked=false) {
    const list=document.getElementById('wardrobeGrid');
    for(const [id,title] of Object.entries(names)){
      const button=document.createElement('button');
      button.type='button';button.dataset.skin=id;
      const locked=id==='laureate'&&!unlocked;
      button.setAttribute('aria-pressed',String(!locked&&current===id));
      button.style.setProperty('--accent',accents[id]);
      const card=document.createElement('canvas');
      card.width=432;card.height=210;
      const text=document.createElement('span');
      text.textContent=title;
      button.append(card,text);
      if(id==='laureate'){
        const note=document.createElement('small');
        note.textContent=locked?'双年展获奖后解锁':'双年展限定';
        text.append(note);
      }
      if(locked){
        button.disabled=true;
        button.setAttribute('aria-label',title+'，双年展获奖后解锁');
      }else button.onclick=()=>choose(id);
      list.append(button);
    }
    let last=-Infinity,bite=-Infinity;
    const preview=bench(list,wear=>{
      if(wear&&!reduce)bite=performance.now();
      render(performance.now());
    });
    function render(t){
      const time=reduce?0:t;
      if(list.hidden && preview){
        const ctx=preview.getContext('2d');
        ctx.clearRect(0,0,792,226);
        const points=Array.from({length:6},(_,i)=>({x:667-i*108,y:119+5*Math.sin(time/370+i*.67)}));
        const open=Math.min(1,Math.max(0,1-(t-bite)/420));
        Art.person(ctx,points,108,time,current);
        head(ctx,points[0].x,points[0].y,133,face,false,open,current);
        window.Trinkets.draw(ctx,points,108,time,open);
        return;
      }
      for(const button of list.children){
        const ctx=button.firstChild.getContext('2d'), id=button.dataset.skin;
        ctx.clearRect(0,0,432,210);
        const points=Array.from({length:6},(_,i)=>({x:349-i*59,y:113+6*Math.sin(time/370+i*.67)}));
        Art.person(ctx,points,59,time,id);
        head(ctx,points[0].x,points[0].y,87,face,false,0,id);
        window.Trinkets?.draw(ctx,points,59,time,0);
      }
    }
    function paint(t){
      if(!list.isConnected)return;
      if(t-last>50){
        last=t;
        render(t);
      }
      if(!reduce)requestAnimationFrame(paint);
    }
    paint(0);
    if(reduce && !face.complete)face.addEventListener('load',()=>paint(100),{once:true});
  }
  window.Outfits={head,menu,names};
})();
