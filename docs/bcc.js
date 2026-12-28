// Use the title slot for warnings, so even a simultaneous +5 pickup stays visible.
window.makeBccChase = (beep,line) => {
  'use strict';
  const ribbon=document.createElement('div');
  ribbon.id='bccStatus';ribbon.hidden=true;
  ribbon.innerHTML='<i aria-hidden="true">!</i><div><b role="status"></b><span></span></div>';
  const header=document.querySelector('#cabinet header');
  header.querySelector('.grip').before(ribbon);
  const label=ribbon.querySelector('b'),detail=ribbon.querySelector('span');
  const face=new Image();
  face.alt='';
  face.onload=()=>ribbon.firstChild.replaceChildren(face);

  let owner,step,prior,from,lost,cut,until;
  function banner(mode,title,subtitle){
    if(ribbon.dataset.mode!==mode){
      ribbon.dataset.mode=mode;
      label.textContent=title;
    }
    if(detail.textContent!==subtitle)detail.textContent=subtitle;
    if(ribbon.hidden)ribbon.hidden=false;
  }
  // updateClock can run twice on a pickup. Drive all changes by simulated steps,
  // never by a wall-clock timeout that might fire in the next game.
  function sync(g,before){
    if(g.rules!==3||g.state==='won'||g.state==='over'||g.state==='ready'){
      if(owner){
        owner=from=prior=cut=null;ribbon.hidden=true;
        header.classList.remove('chaseRound');
      }
      return;
    }
    if(g!==owner){
      if(!face.src)face.src='bcc.png';
      header.classList.add('chaseRound');
      owner=g;step=-1;prior=from=cut=null;lost=until=0;ribbon.hidden=true;
    }
    if(step===g.moves.length)return;
    step=g.moves.length;
    const b=g.bcc,delta=g.bccLost-lost;
    from=prior;
    if(b){
      if(!prior)beep(780,300,.18);
      if(b.warning)banner('warning','BCC 出没',b.warning+' 步后开追');
      else banner('chase','BCC 追击','别碰他 · '+b.remaining+' 步');
    }else if(delta>0){
      beep(320,70,.23);
      banner('hit','BCC · 尾巴 −'+delta,line?.(g)||'学历被打假了');
      cut={cells:before.slice(-delta),at:step};
      until=step+12;
    }else if(prior){
      banner('safe','甩掉 BCC','尾巴保住了！');
      until=step+7;
    }else if(step>=until&&!ribbon.hidden)ribbon.hidden=true;
    prior=b&&{x:b.x,y:b.y};
    lost=g.bccLost;
  }

  function draw(ctx,g,unit,f,t){
    if(owner!==g)return;
    if(cut){
      const age=step-cut.at;
      if(age>=3)cut=null;
      else{
        ctx.save();
        ctx.translate(unit/2,unit/2);
        ctx.scale(unit,unit);
        const p=t?(age+f)/3:0;
        ctx.globalAlpha=1-p;
        for(const pos of cut.cells){
          ctx.save();
          ctx.translate(pos.x,pos.y-p*.4);
          ctx.rotate(Math.PI/4);
          ctx.fillStyle='#ff4056';ctx.fillRect(-.3,-.3,.6,.6);
          ctx.fillStyle='#fff8cf';ctx.fillRect(-.23,-.062,.46,.124);ctx.fillRect(-.062,-.23,.124,.46);
          ctx.restore();
        }
        ctx.restore();
      }
    }
    const b=g.bcc;
    if(!b)return;
    const x=b.x+(from?from.x-b.x:0)*(1-f),y=b.y+(from?from.y-b.y:0)*(1-f);
    const gold='#ffdc4a',red='#fa2648',ink='#190d2d',cream='#fff9db';
    const border=b.warning?gold:red;
    ctx.save();
    ctx.translate((x+.5)*unit,(y+.5)*unit);
    ctx.scale(unit,unit);
    // A toothed collar differentiates the pursuer from the round +5 marker.
    const r=.77+(t ? .055*Math.sin(t/112) : 0);
    ctx.beginPath();
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,d=i%2 ? .54 : r;
      ctx.lineTo(Math.cos(a)*d,Math.sin(a)*d);
    }
    ctx.closePath();
    ctx.strokeStyle=ink;ctx.lineWidth=.085;ctx.stroke();
    ctx.fillStyle=border;ctx.fill();
    ctx.beginPath();ctx.arc(0,0,.49,0,Math.PI*2);
    ctx.fillStyle=ink;ctx.fill();
    ctx.lineWidth=.052;ctx.strokeStyle=cream;ctx.stroke();
    ctx.save();ctx.clip();
    if(face.complete&&face.naturalWidth)ctx.drawImage(face,-.49,-.49,.98,.98);
    else{
      ctx.fillStyle=cream;ctx.font='900 .64px monospace';
      ctx.textAlign='center';ctx.fillText('B',0,.22);
    }
    ctx.restore();
    // A small badge stays inside the board in all four corners.
    ctx.translate(x>g.cols-1.65 ? -.48 : .48,y<.8 ? .5 : -.5);
    ctx.fillStyle=ink;ctx.fillRect(-.32,-.36,.64,.72);
    ctx.fillStyle=b.warning?gold:red;ctx.fillRect(-.26,-.3,.52,.6);
    ctx.fillStyle=b.warning?ink:cream;
    if(b.warning){
      ctx.font='900 .55px monospace';ctx.textAlign='center';
      ctx.fillText(String(b.warning),0,.2);
    }else{
      ctx.fillRect(-.07,-.23,.14,.29);ctx.fillRect(-.07,.12,.14,.12);
    }
    ctx.restore();
  }
  return {sync,draw};
};
