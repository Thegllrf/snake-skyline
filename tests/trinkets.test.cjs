const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const SnakeGame=require('../docs/engine.js');
const source=fs.readFileSync(require.resolve('../docs/trinkets.js'),'utf8');
function closet(saved={},owned=[],icons=[]){
  const localStorage={getItem:k=>saved[k],setItem:(k,v)=>{saved[k]=v}};
  const window={SnakeGame,Bags:{has:id=>owned.includes(id),icon:(c,id)=>icons.push(id)}};
  const document={createElement:()=>({getContext:()=>({
    fillRect(){},save(){},restore(){},translate(){},scale(){}
  })})};
  vm.runInNewContext(source,{window,localStorage,document});
  return window.Trinkets;
}

test('seven free trinkets follow the actual Beijing daily brief rotation',()=>{
  const kit=closet(),seen=new Set();
  for(let day=1;day<=7;day++){
    const date='2026-12-0'+day;
    const current=kit.today(Date.parse(date+'T00:00+08:00'));
    assert.equal(current.title,SnakeGame.brief(date).title);
    assert.equal(current.item.metric,SnakeGame.brief(date).metric);
    assert(kit.available(current.item.id));
    seen.add(current.item.id);
  }
  assert.equal(seen.size,7);
  assert.equal(kit.items.filter(i=>!kit.available(i.id)).length,10);
  for(const item of kit.items){
    assert.equal(kit.image(item.id,1),kit.image(item.id,1));
    assert.equal(kit.image(item.id).width,24);
  }
});

test('one item per slot, opt-out and wardrobe persistence, with bag ownership required',()=>{
  const store={},owned=[];
  const k=closet(store,owned);
  for(const id of ['duck','radar','rocket','shades','bow'])k.toggle(id);
  assert.deepEqual({...k.chosen()},{back:'duck',neck:'radar',tail:'rocket'});
  k.toggle('lunch');k.toggle('pulse');
  owned.push('crown','bow');k.toggle('crown');k.toggle('bow');
  assert.deepEqual({...closet(store,owned).chosen()},{head:'crown',back:'lunch',neck:'bow',tail:'rocket'});
  assert.deepEqual({...closet(store).chosen()},{back:'lunch',tail:'rocket'});
  k.toggle('bow');
  assert.equal(k.chosen().neck,undefined);
  k.clear();
  assert.deepEqual({...closet(store,owned).chosen()},{});
  assert.deepEqual({...closet({'skyline.trinkets':'{"head":"lunch","back":"<bad>"}'}).chosen()},{});
  assert.deepEqual({...closet({'skyline.trinkets':'bad json'}).chosen()},{});
});

test('bites animate only the props, preserve draw state, and hairpins keep the face clear',()=>{
  const kit=closet({},['shades']);
  for(const id of ['duck','radar','rocket','shades'])kit.toggle(id);
  const draw=[];
  let saved=0;
  const ctx={save(){saved++},restore(){saved--},drawImage(...args){draw.push(args)}};
  const points=Array.from({length:5},(_,i)=>({x:130-28*i,y:30}));
  const trace=JSON.stringify(points);
  kit.draw(ctx,points,28,180,0);
  assert.equal(draw.length,3);
  kit.draw(ctx,points,28,210,1);
  assert(draw[3][3]>draw[0][3]);
  kit.head(ctx,130,30,30,false,0,'classic');
  assert.equal(draw.length,7);
  assert.equal(JSON.stringify(points),trace);
  points[4]={...points[0]};
  draw.length=0;
  kit.draw(ctx,points,28,0,0);
  assert.equal(draw.length,2);
  for(const [,x,y,w,h] of draw)assert(Math.hypot(x+w/2-130,y+h/2-30)-w/2>15);
  assert.equal(saved,0);
});

test('hidden outfit combinations follow equipped slots, survive reload and clear on removal',()=>{
  const save={},kit=closet(save);
  assert.equal(kit.secret(),null);
  kit.toggle('mute');kit.toggle('lock');
  assert.equal(kit.secret()[0],'小班家教证');
  assert.match(closet(save).secret()[1],/系统已拦截/);
  kit.toggle('lock');assert.equal(kit.secret(),null);
  for(const [a,b,title] of [['lunch','caps','名校常驻'],['carton','ruler','弹性考勤'],['ring','rocket','榜一见习家属'],['pulse','lock','仅限探视'],['carton','rocket','连续创业者']]){
    kit.clear();kit.toggle(a);kit.toggle(b);assert.equal(kit.secret()[0],title);
  }
});

test('rare items share their actual bag icons, need ownership, and fit all four slots',()=>{
  const owned=[],icons=[],store={},kit=closet(store,owned,icons);
  for(const item of kit.items.filter(i=>i.rarity)){
    const {id,slot}=item;
    assert.match(item.rarity,/^(SSR|UR)$/);
    kit.toggle(id);
    assert.equal(kit.chosen()[slot],undefined);
    owned.push(id);kit.toggle(id);
    assert.equal(kit.chosen()[slot],id);
    assert.equal(kit.image(id),kit.image(id));
  }
  assert.deepEqual(icons,['veil','blackcard','license','fund']);
  assert.deepEqual({...closet(store,owned).chosen()},{head:'veil',neck:'blackcard',tail:'license',back:'fund'});
  const blocked=closet(store);
  const ctx={save(){},restore(){},drawImage(){assert.fail('drew a locked prop')}};
  blocked.draw(ctx,Array.from({length:6},(_,i)=>({x:120-i*24,y:24})),24);
  blocked.head(ctx,100,20,30,false,0,'classic');
});

test('the blank portfolio is a permanent, free back item gated by wearing both props',()=>{
  const saved={},kit=closet(saved,['emperor']);
  kit.toggle('emperor');
  assert.equal(kit.chosen().back,undefined);
  kit.toggle('ring');kit.toggle('ring');kit.toggle('caps');
  assert.equal(kit.available('emperor'),false);
  kit.toggle('duck');kit.toggle('ring');
  assert.equal(kit.available('emperor'),true);
  assert.equal(kit.chosen().back,'duck');
  kit.toggle('emperor');assert.equal(closet(saved).chosen().back,'emperor');
  kit.clear();
  const next=closet(saved);
  assert.equal(next.available('emperor'),true);
  next.toggle('emperor');assert.deepEqual({...next.chosen()},{back:'emperor'});
  next.toggle('emperor');assert.deepEqual({...next.chosen()},{});
  const old={'skyline.trinkets':JSON.stringify({neck:'ring',tail:'caps'})};
  assert(closet(old).available('emperor'));
  assert.equal(closet({'skyline.trinkets':'{"back":"emperor"}'}).chosen().back,undefined);
});

test('combinations expose the new wardrobe lines and preserve earlier secrets',()=>{
  const kit=closet({},['shades','veil','blackcard','fund','pencil']);
  for(const [x,y,title,line] of [
    ['shades','caps','学历滤镜','三次上传毕业证'],
    ['blackcard','lock','家族办公室','三代风控'],
    ['fund','ruler','建筑学世家','沉没成本'],
    ['pencil','mute','独立研究员','同行表示不认识他'],
    ['veil','caps','国际化人才','英文地名'],
    ['lunch','caps','名校常驻','不要放香菜'],
    ['ring','rocket','榜一见习家属','六次婚']
  ]){
    kit.clear();kit.toggle(x);kit.toggle(y);
    const result=kit.secret();
    assert.equal(result[0],title);assert(result[1].includes(line));
  }
  for(const {id} of kit.items)assert(kit.lines[id]);
  assert.match(kit.lines.ruler,/天使轮/);
});
