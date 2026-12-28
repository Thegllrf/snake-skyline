(() => {
  'use strict';
  const lines = ['我的学位，我的学位！','我要开始创业了！','你要用将来完成时看我的功绩'];
  const ink = '#100e32', cream = '#fff9dc';
  const sparks = ['#ffdd4b','#b4ff61','#ff7baf','#68ecff',cream];
  const clamp = t=>Math.min(1,Math.max(0,t));
  const rnd = Math.random;

  // Hand-drawn arcade type and a dazed snake with a gold halo.
  const glyphs = [
    ['    yyyyyy    ','  yy      yy  ','    yyyyyy    ','              ',
     '   ggggggggg  ','  ggggggggggg ','  gbgbgggbgbg ',
     '  ggbgggggbgg ','  gbgbgggbgbg ','  lgggggggggg ',
     '   lgggcccccc ','   llgggcc pp ','  g llggcc  pp','  gg gggcc    ',
     '   gggggcc    ','    lllll     '],
    ['       ######  ',' ##    ######  ','  ##   ##  ##  ','       ##  ##  ',
     '      ##   ####',' ##  ##     ###','  ##           ','     ######### ',
     '     ######### ','   ## ##   ##  ','   ##  ## ##   ','  ##    ###    ',
     '  ##   #####   ',' ##  ###   ####',' ## ##       ##','               '],
    ['               ',' ############# ',' ############# ','           ### ',
     '         ###   ','       ###     ','      ###      ','      ##       ',
     '      ##       ','      ##       ','      ##       ','      ##       ',
     '      ##       ','   #####       ','   ####        ','               ']
  ];
  function lettering() {
    const image = document.createElement('canvas');
    image.width=56; image.height=21;
    const c=image.getContext('2d');
    const colors={g:'#a3fb4d',l:'#42c65d',b:ink,p:'#ff6495',c:cream,y:'#ffe345'};
    for (let pass=0;pass<3;pass++) glyphs.forEach((glyph,k)=>glyph.forEach((row,y)=>{
      for(let x=0;x<row.length;x++) {
        const mark=row[x];
        if(mark===' ') continue;
        const u=x+[2,21,39][k], v=y+1;
        if(pass===0) {c.fillStyle=ink;c.fillRect(u-1,v-1,3,5);}
        else if(pass===1) {c.fillStyle='#6135ba';c.fillRect(u,v+1,1,2);}
        else {
          c.fillStyle=colors[mark] || (y<4?'#fffde5':y<12?'#ffdf55':'#ffaf39');
          c.fillRect(u,v,1,1);
        }
      }
    }));
    return image;
  }

  function star(c,x,y,size,color) {
    c.fillStyle=color;
    c.fillRect(x-size*2.5,y-size/2,size*5,size);
    c.fillRect(x-size/2,y-size*2.5,size,size*5);
    c.fillStyle=cream;
    c.fillRect(x-size/2,y-size/2,size,size);
  }

  function caption(c,w,h,quote,logo,t) {
    const size=Math.min(w/16.5,h/8.6,36);
    const u=size/7;
    const p=clamp((t-155)/165), q=clamp((t-290)/185);
    c.save();
    c.translate(w/2,h/2);
    if(p) {
      c.save();
      c.globalAlpha=p;
      c.translate(0,-size*1.46+(1-p)*size);
      const scale=1+.08*Math.sin(p*Math.PI);
      c.scale(scale,scale);
      c.font='900 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
      c.textBaseline='middle';c.textAlign='center';
      const a=c.measureText(quote).width/2+size;
      // Stepped speech balloon and a pixel tail pointing to the snake.
      for(const [edge,y,color] of [[1,1.7,'#633ebc'],[1,0,ink],[0,0,cream]]) {
        const b=a+u*edge, d=u*(7+edge);
        c.fillStyle=color;
        c.fillRect(-b+2*u,y*u-d,2*b-4*u,2*d);
        c.fillRect(-b+u,y*u-d+u,2*b-2*u,2*d-2*u);
        c.fillRect(-b,y*u-d+2*u,2*b,2*d-4*u);
        for(let i=0;i<3;i++) c.fillRect(-size*2.6-edge*u,(6+i*1.5+y)*u,(5-i*1.5+edge*2)*u,2*u);
      }
      c.fillStyle=ink;c.fillText(quote,0,0);
      c.restore();
    }
    if(q) {
      c.globalAlpha=q;
      c.translate(0,1.38*size+(1-q)*size);
      const s=size*(1+.12*Math.sin(q*Math.PI));
      c.imageSmoothingEnabled=false;
      c.drawImage(logo,-4*s,-1.5*s,8*s,3*s);
      for(const sign of [-1,1]) {
        star(c,sign*5*s,-.42*s,u*1.3,'#ffde4a');
        star(c,sign*4.45*s,.6*s,u*.77,'#ac96fc');
      }
    }
    c.restore();
  }

  window.playFinale = (canvas, game, reduced, complete) => {
    const area=canvas.closest('#arena') || canvas.parentElement;
    const bounds=area.getBoundingClientRect(), box=canvas.getBoundingClientRect();
    const w=bounds.width,h=bounds.height,dpr=Math.min(3,devicePixelRatio || 1);
    const left=box.left-bounds.left,top=box.top-bounds.top,unit=box.width/game.cols;
    const layer=document.createElement('canvas'), c=layer.getContext('2d');
    const quote=lines[Math.floor(rnd()*lines.length)],logo=lettering();
    const still=reduced===true || reduced?.matches;
    const oldPosition=area.style.position;
    if(getComputedStyle(area).position==='static') area.style.position='relative';
    layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:100;pointer-events:auto;touch-action:none;border-radius:8px';
    layer.width=Math.round(w*dpr);layer.height=Math.round(h*dpr);
    layer.setAttribute('role','status');
    layer.setAttribute('aria-label',quote+' 🐍 没了');
    c.scale(dpr,dpr);
    area.append(layer);

    // Capture outside the board too, including the D-pad and keyboard shortcuts.
    const guard=new AbortController();
    for(const type of ['pointerdown','touchstart','click','contextmenu','keydown']) {
      window.addEventListener(type,e=>{
        if(type==='keydown' && (e.metaKey || e.ctrlKey || e.altKey)) return;
        e.preventDefault();e.stopImmediatePropagation();
      },{capture:true,passive:false,signal:guard.signal});
    }
    let frame;
    setTimeout(()=>{
      cancelAnimationFrame(frame);
      guard.abort();layer.remove();
      area.style.position=oldPosition;
      complete();
    },still?720:1320);

    const start=performance.now();
    const chain=game.snake.map(({x,y},i)=>({
      x:left+(x+.5)*unit,y:top+(y+.5)*unit,
      delay:Math.min(36,215/game.snake.length)*i
    }));
    const particles=[];
    if(!still) chain.forEach(({x,y,delay},i)=>{
      const n=i ? Math.max(1,Math.min(8,Math.floor(160/chain.length))) : 30;
      for(let j=0;j<n;j++) {
        const a=rnd()*Math.PI*2, speed=unit*(1+rnd()*(i?2:4));
        particles.push({x,y,delay,life:285+rnd()*395,vx:speed*Math.cos(a),vy:speed*Math.sin(a)-unit,
          size:(.12+rnd()*.21)*unit,color:sparks[j%sparks.length],kind:j%5});
      }
    });

    // Remove the body from head to tail, keeping the actual last frame underneath.
    const night=c.createLinearGradient(0,top,0,top+box.height);
    night.addColorStop(0,'#141940');night.addColorStop(1,'#161d46');
    function paint(now) {
      const t=still?1000:now-start;
      c.clearRect(0,0,w,h);
      c.save();
      c.beginPath();c.rect(left,top,box.width,box.height);c.clip();
      c.beginPath();
      for(const p of chain) {
        const r=clamp((t-p.delay)/99)*unit*1.35;
        c.rect(p.x-r,p.y-r,2*r,2*r);
      }
      c.clip();
      c.fillStyle=night;c.fillRect(left,top,box.width,box.height);
      c.fillStyle='#949aff21';
      for(let x=1;x<game.cols;x++) c.fillRect(left+x*unit,top,1,box.height);
      for(let y=1;y<game.rows;y++) c.fillRect(left,top+y*unit,box.width,1);
      c.restore();
      c.fillStyle='rgba(10,8,43,'+.74*clamp(t/340)+')';c.fillRect(0,0,w,h);
      for(const p of particles) {
        const f=(t-p.delay)/p.life;
        if(f<0 || f>=1) continue;
        const u=1-(1-f)**2,x=p.x+u*p.vx,y=p.y+u*p.vy+unit*3*f*f,s=p.size*(1-f);
        if(p.kind===0) star(c,x,y,s*.72,p.color);
        else if(p.kind===1 && canvas.width && canvas.height) {
          // Throw little fragments of the real costume and portrait into the burst.
          const sx=(p.x-left)/box.width*canvas.width,sy=(p.y-top)/box.height*canvas.height;
          const r=canvas.width/game.cols*.19;
          c.drawImage(canvas,sx-r,sy-r,2*r,2*r,x-s,y-s,2*s,2*s);
        } else {
          c.fillStyle=p.color;c.fillRect(x-s/2,y-s/2,s,s);
        }
      }
      caption(c,w,h,quote,logo,t);
      if(t<945) frame=requestAnimationFrame(paint);
    }
    paint(start);
  };
})();
