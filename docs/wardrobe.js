(() => {
  'use strict';
  const names = {classic:'条纹衫',mecha:'机甲',chick:'小鸡',ceo:'霸总'};
  const accents={classic:'#9af58a',mecha:'#60ecff',chick:'#ffde57',ceo:'#ffb169'};
  const ink='#11122b';
  function fill(ctx,d,color,line=ink,w=8) {
    const path=new Path2D(d);
    ctx.fillStyle=color;ctx.fill(path);
    if (line) {ctx.strokeStyle=line;ctx.lineWidth=w;ctx.stroke(path);}
  }
  function head(ctx,x,y,size,face,graduated,open,skin) {
    Art.head(ctx,x,y,size,face,graduated,open,skin,accessories);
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
  // The selector uses the same artwork, including the player's head, as the board.
  function menu(current,face,choose,reduce) {
    const list=document.getElementById('wardrobeGrid');
    for(const [id,title] of Object.entries(names)){
      const button=document.createElement('button');
      button.type='button';button.dataset.skin=id;
      button.setAttribute('aria-pressed',String(current===id));
      button.style.setProperty('--accent',accents[id]);
      const card=document.createElement('canvas');
      card.width=432;card.height=210;
      const text=document.createElement('span');
      text.textContent=title;
      button.append(card,text);
      button.onclick=()=>choose(id);
      list.append(button);
    }
    let last=-Infinity;
    function paint(t){
      if(!list.isConnected)return;
      if(t-last>50){
        last=t;
        for(const button of list.children){
          const ctx=button.firstChild.getContext('2d'), id=button.dataset.skin;
          ctx.clearRect(0,0,432,210);
          const time=reduce?0:t;
          const points=Array.from({length:6},(_,i)=>({x:349-i*59,y:113+6*Math.sin(time/370+i*.67)}));
          Art.person(ctx,points,59,time,id);
          head(ctx,points[0].x,points[0].y,87,face,false,0,id);
        }
      }
      if(!reduce)requestAnimationFrame(paint);
    }
    paint(0);
    if(reduce && !face.complete)face.addEventListener('load',()=>paint(100),{once:true});
  }
  window.Outfits={head,menu,names};
})();
